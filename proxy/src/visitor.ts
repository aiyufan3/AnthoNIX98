/**
 * The part of an address that stands for one visitor. A home or a phone gets a whole IPv6 network, so its first half
 * is what counts.
 */
export function network(given: string): string {
  // An IPv4 address is sometimes written inside an IPv6 one.
  const address = given.replace(/^::ffff:(?=\d+\.)/i, '');
  if (!address.includes(':')) return address;
  const [front = '', back] = address.toLowerCase().split('::');
  const head = front.split(':').filter(Boolean);
  const tail = (back ?? '').split(':').filter(Boolean);
  const gap = back === undefined ? 0 : Math.max(0, 8 - head.length - tail.length);
  const parts = [...head, ...Array<string>(gap).fill('0'), ...tail];
  return parts
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ''))
    .join(':');
}

/** A name for a visitor that says nothing about them, changes every day, and cannot be worked out without the key. */
export async function visitorName(address: string, day: string, key: string): Promise<string> {
  const data = new TextEncoder().encode(`${day} ${network(address)} ${key}`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash).slice(0, 16)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
