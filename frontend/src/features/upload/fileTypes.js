// Shared by upload and preview drop zones; preserves existing extension validation.
const ALLOWED_EXTENSIONS = [".pdf", ".png", ".jpg", ".jpeg"];
export function isAllowedFile(file) {
  return ALLOWED_EXTENSIONS.some((extension) =>
    file.name.toLowerCase().endsWith(extension),
  );
}
