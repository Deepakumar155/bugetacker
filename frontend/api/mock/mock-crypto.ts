export async function hashPassword(email: string, password: string): Promise<string> {
  const text = `${email.trim().toLowerCase()}:${password}`;

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // http://<ip>:3000 maari non-secure context-la crypto.subtle irukkaadhu
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (h * 33) ^ text.charCodeAt(i);
  return `fallback-${(h >>> 0).toString(16)}`;
}