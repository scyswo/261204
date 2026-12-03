"""使用模擬 MSSQL / LibreChat，不需要外部服務或真實 Token。

執行：PYTHONPATH=backend venv/bin/python -m unittest discover -s backend/test -p test_test_permissions.py
"""
import importlib.util
import json
import os
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from types import ModuleType
from unittest.mock import AsyncMock, MagicMock, patch

# 開發環境尚未安裝 pyodbc 時，只在本測試程序提供介面替身。
if importlib.util.find_spec('pyodbc') is None:
    driver = ModuleType('pyodbc')
    driver.Error = type('DatabaseError', (Exception,), {})
    driver.Connection = object
    driver.connect = MagicMock()
    sys.modules['pyodbc'] = driver

import pyodbc
from fastapi.testclient import TestClient
from app import app
from database.db_conn import get_mssql_connection
from services.auth.auth import get_current_user
from services.auth.user_store import upsert_user


class PermissionTests(unittest.TestCase):
    def setUp(self):
        self.auth = {'token': 'test-token', 'claims': {'oid': 'test-oid', 'name': 'Test', 'preferred_username': 'test@example.com'}}
        app.dependency_overrides[get_current_user] = lambda: self.auth
        self.client = TestClient(app)
        self.profile_patch = patch('services.auth.permissions.upsert_user')
        self.profile = self.profile_patch.start()
        self.profile.return_value = {'oid': 'test-oid', 'email': 'test@example.com', 'name': 'Test', 'can_manage_tests': False, 'admin_account': False}
        self.record = self.enterContext(patch('route.documents_router.create_document_record'))
        self.agent_patch = patch('route.documents_router.call_librechat', new_callable=AsyncMock)
        self.agent = self.agent_patch.start()
        self.agent.return_value = MagicMock(status_code=200)
        self.agent.return_value.json.return_value = {'output': [{'type': 'message', 'content': [{'type': 'output_text', 'text': 'OK'}]}]}

    def tearDown(self):
        app.dependency_overrides.clear()
        self.profile_patch.stop()
        self.agent_patch.stop()
        self.client.close()

    def chat(self, **payload):
        # 助手只能延續辨識那一輪的對話，所以預設就帶著 previous_response_id。
        return self.client.post('/api/v1/chat/completions', json={
            'user_message': 'hello', 'previous_response_id': 'resp_extraction', **payload,
        })

    def extract(self, **payload):
        return self.client.post('/api/v1/documents/extractions', json={'user_message': 'hello', **payload})

    def test_upload_stores_by_owner_and_date_and_preview_reads_same_file(self):
        from datetime import datetime

        with TemporaryDirectory() as directory:
            root = Path(directory)
            with patch('route.documents_router.DOCUMENT_ROOT', root), patch('services.document.document_service.DOCUMENT_ROOT', root), patch('route.documents_router.datetime') as clock:
                clock.now.return_value = datetime(2026, 9, 11, 15, 30, 0, 123456)
                content = b'%PDF-1.7 original file bytes'
                response = self.client.post('/api/v1/documents/upload', files={'file': ('invoice.pdf', content, 'application/pdf')})
                self.assertEqual(response.status_code, 200)
                document_id = response.json()['document_id']
                self.assertEqual(document_id, 'test-oid/20260911/invoice_20260911153000123456.pdf')
                self.assertEqual((root / document_id).read_bytes(), content)
                self.record.assert_called_once_with(document_id, 'test-oid', 'invoice.pdf', 'pdf')
                preview = self.client.get('/api/v1/documents/preview', params={'document_id': document_id})
                self.assertEqual(preview.status_code, 200)
                self.assertEqual(preview.content, content)
        self.agent.assert_not_called()

    def test_upload_database_failure_removes_file_and_hides_details(self):
        self.record.side_effect = pyodbc.Error('private database details')
        with TemporaryDirectory() as directory, patch('route.documents_router.DOCUMENT_ROOT', Path(directory)):
            response = self.client.post('/api/v1/documents/upload', files={'file': ('invoice.pdf', b'pdf', 'application/pdf')})
            self.assertEqual(response.status_code, 503)
            self.assertNotIn('private database details', response.text)
            self.assertFalse(any(path.is_file() for path in Path(directory).rglob('*')))

    def test_upload_write_failure_does_not_create_record(self):
        with TemporaryDirectory() as directory, patch('route.documents_router.DOCUMENT_ROOT', Path(directory)), patch('builtins.open', side_effect=OSError('disk full')):
            response = self.client.post('/api/v1/documents/upload', files={'file': ('invoice.pdf', b'pdf', 'application/pdf')})
            self.assertEqual(response.status_code, 500)
            self.record.assert_not_called()

    def test_upload_uses_original_filename_and_normalized_extension(self):
        with TemporaryDirectory() as directory, patch('route.documents_router.DOCUMENT_ROOT', Path(directory)):
            response = self.client.post('/api/v1/documents/upload', files={'file': ('收據.PNG', b'image', 'image/png')})
            self.assertEqual(response.status_code, 200)
            self.record.assert_called_once_with(response.json()['document_id'], 'test-oid', '收據.PNG', 'png')
            self.profile.assert_called_once_with('test-oid', 'test@example.com', 'Test')

    def test_profile_syncs_only_verified_identity(self):
        self.assertEqual(self.client.get('/api/v1/user').status_code, 200)
        self.profile.assert_called_once_with('test-oid', 'test@example.com', 'Test')

    def test_missing_identity_rejected(self):
        self.auth['claims'].pop('oid')
        self.assertEqual(self.client.get('/api/v1/user').status_code, 401)
        self.profile.assert_not_called()

    def test_anonymous_rejected(self):
        app.dependency_overrides.clear()
        self.assertIn(self.chat().status_code, (401, 403))
        self.agent.assert_not_called()

    def test_chat_without_previous_response_is_unavailable(self):
        for payload in ({'previous_response_id': None}, {'previous_response_id': ''}):
            with self.subTest(payload=payload):
                response = self.chat(**payload)
                self.assertEqual(response.status_code, 409)
                # 前端靠這個 code 把助手關掉，不是只顯示一句錯誤訊息。
                self.assertEqual(response.json()['detail']['code'], 'assistant_unavailable')
        self.assertEqual(self.client.post('/api/v1/chat/completions', json={'user_message': 'hi'}).status_code, 409)
        self.agent.assert_not_called()

    def test_chat_continues_conversation_without_resending_any_file(self):
        response = self.chat(user_message='金額對嗎？', previous_response_id='resp_1')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'message': 'OK', 'response_id': None})
        args = self.agent.call_args
        self.assertEqual(args.args[0], '金額對嗎？')
        self.assertEqual(args.kwargs['previous_response_id'], 'resp_1')
        # 文件只在辨識那一輪送過，追問不得再夾帶任何附件。
        self.assertNotIn('file_base64', args.kwargs)
        self.profile.assert_not_called()

    def test_chat_ignores_document_and_attachment_fields(self):
        with patch('route.documents_router.read_document_file') as read:
            response = self.chat(document_id='DOC_TEST', image={'base64': 'iVBORw0KGgo=', 'mime_type': 'image/png'})
            self.assertEqual(response.status_code, 200)
            read.assert_not_called()
        self.assertNotIn('file_base64', self.agent.call_args.kwargs)

    def test_extraction_forwards_document_bytes_and_returns_conversation_id(self):
        import base64

        with TemporaryDirectory() as directory:
            root = Path(directory)
            day = root / 'test-oid' / '20260911'
            day.mkdir(parents=True)
            for filename, mime_type in [('invoice.pdf', 'application/pdf'), ('receipt.png', 'image/png')]:
                content = b'original file bytes\x00\xff'
                (day / filename).write_bytes(content)
                with self.subTest(filename=filename), patch('services.document.document_service.DOCUMENT_ROOT', root):
                    self.agent.reset_mock()
                    fields = {'日期': '2026-09-11', '金額': 0, '自訂欄位': None}
                    self.agent.return_value.json.return_value = {
                        'id': 'resp_extraction',
                        'output': [{'type': 'message', 'content': [
                            {'type': 'output_text', 'text': json.dumps(fields, ensure_ascii=False)},
                        ]}],
                    }
                    response = self.extract(
                        user_message='擷取日期與金額',
                        selected_fields=['日期', '金額', '自訂欄位'],
                        document_id=f'test-oid/20260911/{filename}',
                    )
                    self.assertEqual(response.status_code, 200)
                    # 欄位包在 fields 裡，response_id 是助手後續追問的起點。
                    self.assertEqual(response.json(), {'fields': fields, 'response_id': 'resp_extraction'})
                    self.agent.assert_awaited_once()
                    args = self.agent.call_args
                    for field in ['日期', '金額', '自訂欄位']:
                        self.assertIn(field, args.args[0])
                    self.assertEqual(args.args[1], 'test-token')
                    self.assertEqual(base64.b64decode(args.kwargs['file_base64']), content)
                    self.assertEqual(args.kwargs['filename'], filename)
                    self.assertEqual(args.kwargs['mime_type'], mime_type)
        self.profile.assert_not_called()

    def test_extraction_rejects_missing_or_other_users_document(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            other = root / 'other-oid'
            other.mkdir()
            (other / 'private.pdf').write_bytes(b'private')
            with patch('services.document.document_service.DOCUMENT_ROOT', root):
                for document_id in ['other-oid/private.pdf', 'test-oid/missing.pdf', 'test-oid/../../outside.pdf']:
                    with self.subTest(document_id=document_id):
                        self.assertEqual(self.extract(document_id=document_id).status_code, 404)
        self.agent.assert_not_called()

    def test_extraction_without_document_is_rejected(self):
        self.assertEqual(self.extract().status_code, 404)
        self.agent.assert_not_called()

    def test_extraction_rejects_invalid_output_without_leaking_raw_text(self):
        for output in ['private raw text', '{"金額":0,"extra":1}', '{}', '{"金額":0', '{"金額":NaN}']:
            with self.subTest(output=output), patch('route.documents_router.read_document_file', return_value=('ZmlsZQ==', 'invoice.pdf', 'application/pdf')):
                self.agent.return_value.json.return_value = {'output': [{'type': 'message', 'content': [{'type': 'output_text', 'text': output}]}]}
                response = self.client.post('/api/v1/documents/extractions', json={
                    'user_message': '', 'document_id': 'test-oid/invoice.pdf', 'selected_fields': ['金額'],
                })
                self.assertEqual(response.status_code, 502)
                self.assertNotIn('private raw text', response.text)
                self.assertNotIn('message', response.json())

    def test_extraction_requires_nonempty_unique_fields(self):
        with patch('route.documents_router.read_document_file', return_value=('ZmlsZQ==', 'invoice.pdf', 'application/pdf')):
            for fields in [None, [], [' '], ['金額', '金額']]:
                response = self.client.post('/api/v1/documents/extractions', json={
                    'user_message': '', 'document_id': 'test-oid/invoice.pdf', 'selected_fields': fields,
                })
                self.assertEqual(response.status_code, 422)
        self.agent.assert_not_called()

    def test_database_unavailable_fails_closed(self):
        self.profile.side_effect = pyodbc.Error('private connection info')
        response = self.client.get('/api/v1/user')
        self.assertEqual(response.status_code, 503)
        self.assertNotIn('private', response.text)
        self.agent.assert_not_called()

    def test_missing_file_rejected(self):
        with patch('services.document.document_service.find_document', return_value=None):
            self.assertEqual(self.extract(document_id='DOC_MISSING').status_code, 404)
        self.agent.assert_not_called()


    def test_test_permission_does_not_grant_account_management(self):
        self.profile.return_value['can_manage_tests'] = True
        with patch('route.user.list_users') as read, patch('route.user.set_test_permission') as write:
            self.assertEqual(self.client.get('/api/v1/users').status_code, 403)
            self.assertEqual(self.client.patch('/api/v1/users/11111111-1111-1111-1111-111111111111/test-permission', json={'can_manage_tests': True}).status_code, 403)
            read.assert_not_called()
            write.assert_not_called()

    def test_admin_can_list_and_update_test_permission(self):
        self.profile.return_value['admin_account'] = True
        target = {**self.profile.return_value, 'oid': '11111111-1111-1111-1111-111111111111', 'can_manage_tests': True}
        with patch('route.user.list_users', return_value=[target]), patch('route.user.set_test_permission', return_value=target) as write:
            self.assertEqual(self.client.get('/api/v1/users').json(), [target])
            response = self.client.patch('/api/v1/users/' + target['oid'] + '/test-permission', json={'can_manage_tests': True})
            self.assertEqual(response.status_code, 200)
            self.assertTrue(response.json()['can_manage_tests'])
            write.assert_called_once_with(target['oid'], True)

    def test_admin_cannot_assign_admin_role_through_test_api(self):
        self.profile.return_value['admin_account'] = True
        with patch('route.user.set_test_permission') as write:
            response = self.client.patch('/api/v1/users/11111111-1111-1111-1111-111111111111/test-permission', json={'can_manage_tests': True, 'admin_account': True})
            self.assertEqual(response.status_code, 422)
            write.assert_not_called()

    def test_update_validates_user_and_boolean(self):
        self.profile.return_value['admin_account'] = True
        path = '/api/v1/users/11111111-1111-1111-1111-111111111111/test-permission'
        with patch('route.user.set_test_permission', return_value=None) as write:
            self.assertEqual(self.client.patch(path, json={'can_manage_tests': 'false'}).status_code, 422)
            self.assertEqual(self.client.patch('/api/v1/users/invalid/test-permission', json={'can_manage_tests': True}).status_code, 422)
            write.assert_not_called()
            self.assertEqual(self.client.patch(path, json={'can_manage_tests': False}).status_code, 404)

    def test_admin_database_failure_is_reported_without_secrets(self):
        self.profile.return_value['admin_account'] = True
        with patch('route.user.list_users', side_effect=pyodbc.Error('secret')):
            response = self.client.get('/api/v1/users')
            self.assertEqual(response.status_code, 503)
            self.assertNotIn('secret', response.text)
        with patch('route.user.set_test_permission', side_effect=pyodbc.Error('secret')):
            response = self.client.patch('/api/v1/users/11111111-1111-1111-1111-111111111111/test-permission', json={'can_manage_tests': False})
            self.assertEqual(response.status_code, 503)
            self.assertNotIn('secret', response.text)


class LibreChatImageTests(unittest.IsolatedAsyncioTestCase):
    async def test_image_and_pdf_use_matching_endpoint_and_payload(self):
        from services.librechat.librechat_service import call_librechat

        with patch('services.librechat.librechat_service.LIBRECHAT_BASE_URL', 'https://librechat.example'), patch('services.librechat.librechat_service.httpx.AsyncClient') as client:
            post = client.return_value.__aenter__.return_value.post
            post.return_value = MagicMock(status_code=200)
            for mime_type in ['image/png', 'image/jpeg', 'application/pdf']:
                await call_librechat('看附件', 'test-token', file_base64='YWJj', filename='attachment', mime_type=mime_type)
                payload = post.call_args.kwargs['json']
                data_url = f'data:{mime_type};base64,YWJj'
                if mime_type.startswith('image/'):
                    self.assertEqual(post.call_args.args[0], 'https://librechat.example/api/agents/v1/chat/completions')
                    self.assertEqual(set(payload), {'model', 'messages', 'store', 'stream'})
                    self.assertTrue(payload['store'])
                    self.assertFalse(payload['stream'])
                    self.assertEqual(payload['messages'], [{
                        'role': 'user', 'content': [
                            {'type': 'text', 'text': '看附件'},
                            {'type': 'image_url', 'image_url': {'url': data_url}},
                        ],
                    }])
                else:
                    self.assertEqual(post.call_args.args[0], 'https://librechat.example/api/agents/v1/responses')
                    self.assertNotIn('messages', payload)
                    self.assertEqual(payload['input'][0]['content'], [
                        {'type': 'input_text', 'text': '看附件'},
                        {'type': 'input_file', 'filename': 'attachment', 'file_data': data_url},
                    ])
                    self.assertFalse(payload['stream'])
                self.assertEqual(post.call_args.kwargs['headers']['Authorization'], 'Bearer test-token')

    async def test_both_response_formats_are_parsed(self):
        import httpx
        from services.librechat.librechat_service import extract_message_content
        from schemas.chat_schemas import LibreChatError

        for body in [
            {'choices': [{'message': {'content': '看到了圖片'}}]},
            {'choices': [{'message': {'content': [{'type': 'text', 'text': '看到了'}, {'type': 'text', 'text': '圖片'}]}}]},
            {'output': [{'type': 'message', 'content': [{'type': 'output_text', 'text': '看到了圖片'}]}]},
        ]:
            self.assertEqual(extract_message_content(httpx.Response(200, json=body)), '看到了圖片')
        with self.assertRaises(LibreChatError):
            extract_message_content(httpx.Response(200, json={'choices': [{'message': {'content': None}}]}))


class DatabaseTests(unittest.TestCase):
    def test_document_record_commits_metadata_and_closes(self):
        from database.document_store import create_document_record

        with patch('database.document_store.get_mssql_connection') as connect:
            conn = connect.return_value
            create_document_record('owner/date/file.pdf', 'owner', 'file.pdf', 'pdf')
            args = conn.cursor.return_value.execute.call_args.args
            self.assertIn('(document_id, uid, filenname, filetype)', args[0])
            self.assertEqual(args[1:], ('owner/date/file.pdf', 'owner', 'file.pdf', 'pdf'))
            conn.commit.assert_called_once()
            conn.rollback.assert_not_called()
            conn.close.assert_called_once()

    def test_document_record_commit_failure_rolls_back(self):
        from database.document_store import create_document_record

        with patch('database.document_store.get_mssql_connection') as connect:
            conn = connect.return_value
            conn.commit.side_effect = pyodbc.Error('failed')
            with self.assertRaises(pyodbc.Error):
                create_document_record('owner/date/file.pdf', 'owner', 'file.pdf', 'pdf')
            conn.rollback.assert_called_once()
            conn.close.assert_called_once()

    def test_ssl_settings_and_escaping(self):
        env = {'MSSQL_SERVER': 'localhost', 'MSSQL_DATABASE': 'test', 'MSSQL_USER': 'user', 'MSSQL_PASSWORD': 'a;}b'}
        for value, expected in ((None, 'yes'), ('false', 'no'), ('TRUE', 'yes')):
            with self.subTest(value=value), patch.dict(os.environ, env, clear=True), patch('database.db_conn.pyodbc.connect') as connect:
                if value is not None:
                    os.environ['MSSQL_SSL_CERTIFICATE'] = value
                get_mssql_connection()
                connection = connect.call_args.args[0]
                self.assertIn('Encrypt={' + expected + '}', connection)
                self.assertIn('PWD={a;}}b}', connection)
                self.assertIn('TrustServerCertificate={no}', connection)
        with patch.dict(os.environ, {**env, 'MSSQL_SSL_CERTIFICATE': 'invalid'}, clear=True):
            with self.assertRaises(ValueError):
                get_mssql_connection()

    def test_login_preserves_existing_permission_and_closes_connection(self):
        with patch('services.auth.user_store.get_mssql_connection') as connect:
            conn = connect.return_value
            cursor = conn.cursor.return_value
            cursor.fetchone.side_effect = [('oid',), ('oid', 'new@example.com', 'New', True, False)]
            result = upsert_user('oid', 'new@example.com', 'New')
            self.assertTrue(result['can_manage_tests'])
            update = cursor.execute.call_args_list[1].args[0]
            self.assertNotIn('can_manage_tests', update)
            conn.commit.assert_called_once()
            conn.close.assert_called_once()

    def test_database_failure_rolls_back_and_closes(self):
        with patch('services.auth.user_store.get_mssql_connection') as connect:
            conn = connect.return_value
            conn.cursor.return_value.execute.side_effect = pyodbc.Error('failed')
            with self.assertRaises(pyodbc.Error):
                upsert_user('oid', 'email', 'name')
            conn.rollback.assert_called_once()
            conn.close.assert_called_once()


if __name__ == '__main__':
    unittest.main()
