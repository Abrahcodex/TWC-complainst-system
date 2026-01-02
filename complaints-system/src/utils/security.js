// Security utilities for the complaints system

// Simple password hashing function (for demo purposes only)
// In production, use bcrypt or similar
export function hashPassword(password) {
  // Simple hash function - NOT secure for production
  let hash = 0;
  for (let i = 0; i < password.length; i++) {
    const char = password.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash).toString(36);
}

// Verify password
export function verifyPassword(password, hashedPassword) {
  return hashPassword(password) === hashedPassword;
}

// Sanitize input to prevent XSS
export function sanitizeInput(input) {
  if (typeof input !== 'string') return input;
  const div = document.createElement('div');
  div.textContent = input;
  return div.innerHTML;
}

// Sanitize HTML content
export function sanitizeHTML(html) {
  if (typeof html !== 'string') return html;
  const div = document.createElement('div');
  div.textContent = html;
  return div.innerHTML;
}

// Validate file type - supports all common document types
// When called without allowedTypes parameter, accepts ALL file types
export function isValidFileType(file, allowedTypes = null) {
  // If no allowedTypes specified, accept all file types (for maximum compatibility)
  if (allowedTypes === null || allowedTypes === undefined) {
    return true;
  }
  
  // If allowedTypes is provided as an array, check against it
  if (Array.isArray(allowedTypes)) {
    return allowedTypes.includes(file.type);
  }
  
  // If file has no type (unknown), allow it
  if (!file.type || file.type === '') {
    return true;
  }
  
  // Default behavior: accept all file types
  return true;
}

// Validate file size (default 10MB)
export function isValidFileSize(file, maxSizeMB = 10) {
  const maxSizeBytes = maxSizeMB * 1024 * 1024;
  return file.size <= maxSizeBytes;
}

// Format file size for display
export function formatFileSize(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}
