export function safeNextPath(value: string | null): string {
  const hasControlCharacter = Array.from(value ?? '').some((character) => {
    const code = character.charCodeAt(0);

    return code < 32 || code === 127;
  });

  if (!value || value.includes('\\') || hasControlCharacter) {
    return '/home-v2';
  }

  const origin = 'https://eglise.invalid';
  let destination: URL;

  try {
    destination = new URL(value, origin);
  } catch {
    return '/home-v2';
  }

  if (
    destination.origin !== origin ||
    !destination.pathname.startsWith('/') ||
    destination.pathname.startsWith('//')
  ) {
    return '/home-v2';
  }

  return `${destination.pathname}${destination.search}${destination.hash}`;
}
