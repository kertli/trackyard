import { Pipe, PipeTransform } from '@angular/core';

/**
 * Prepares Jira's rendered HTML: points relative links at Jira and drops images, which would
 * need authentication. The result still goes through Angular's sanitizer via `[innerHTML]`.
 */
@Pipe({ name: 'richText' })
export class RichTextPipe implements PipeTransform {
  transform(html: string, baseUrl: string): string {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    for (const image of doc.querySelectorAll('img')) {
      image.replaceWith(`[image${image.alt ? `: ${image.alt}` : ''}]`);
    }
    const origin = new URL(baseUrl).origin;
    for (const link of doc.querySelectorAll('a[href]')) {
      const href = link.getAttribute('href')!;
      if (href.startsWith('/')) {
        link.setAttribute('href', `${origin}${href}`);
      }
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener');
    }
    return doc.body.innerHTML;
  }
}
