import type { HtmlTagDescriptor } from 'vite';

interface Site {
  readonly name: string;
  readonly title: string;
  readonly description: string;
}

export const PICTURE = { file: 'social-preview.png', width: 1280, height: 640 };

/**
 * What search engines and shared links show. Those need full addresses, so the address, the picture and the canonical
 * link are only there when the build knows where the site will live. The Pages workflow tells it.
 */
export function pageTags(site: Site, address?: string): HtmlTagDescriptor[] {
  const meta = (key: 'name' | 'property', name: string, content: string): HtmlTagDescriptor => ({
    tag: 'meta',
    attrs: { [key]: name, content },
    injectTo: 'head',
  });
  const url = address ? `${address.replace(/\/+$/, '')}/` : undefined;
  return [
    { tag: 'title', children: site.title, injectTo: 'head' },
    meta('name', 'description', site.description),
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', site.name),
    meta('property', 'og:title', site.title),
    meta('property', 'og:description', site.description),
    meta('name', 'twitter:card', url ? 'summary_large_image' : 'summary'),
    meta('name', 'twitter:title', site.title),
    meta('name', 'twitter:description', site.description),
    ...(url
      ? [
          { tag: 'link', attrs: { rel: 'canonical', href: url }, injectTo: 'head' as const },
          meta('property', 'og:url', url),
          meta('property', 'og:image', url + PICTURE.file),
          meta('property', 'og:image:width', String(PICTURE.width)),
          meta('property', 'og:image:height', String(PICTURE.height)),
          meta('property', 'og:image:alt', site.title),
          meta('name', 'twitter:image', url + PICTURE.file),
        ]
      : []),
  ];
}
