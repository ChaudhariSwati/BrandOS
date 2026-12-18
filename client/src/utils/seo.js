import { useEffect } from 'react';

export function setSeo({ title, description, canonicalPath, structuredData, noindex = false }) {
  document.title = title;

  const ensureMeta = (selector, attributes) => {
    let element = document.head.querySelector(selector);
    if (!element) {
      element = document.createElement('meta');
      document.head.appendChild(element);
    }
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
    return element;
  };

  ensureMeta('meta[name="description"]', { name: 'description', content: description });
  ensureMeta('meta[name="robots"]', { name: 'robots', content: noindex ? 'noindex,nofollow' : 'index,follow' });
  ensureMeta('meta[property="og:title"]', { property: 'og:title', content: title });
  ensureMeta('meta[property="og:description"]', { property: 'og:description', content: description });
  ensureMeta('meta[property="og:type"]', { property: 'og:type', content: 'website' });
  ensureMeta('meta[property="og:url"]', { property: 'og:url', content: `https://brand-os-beige.vercel.app${canonicalPath}` });
  ensureMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' });
  ensureMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: title });
  ensureMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: description });

  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.appendChild(canonical);
  }
  canonical.href = `https://brand-os-beige.vercel.app${canonicalPath}`;

  let jsonLd = document.head.querySelector('script[data-brandos-jsonld]');
  if (!jsonLd) {
    jsonLd = document.createElement('script');
    jsonLd.type = 'application/ld+json';
    jsonLd.setAttribute('data-brandos-jsonld', 'true');
    document.head.appendChild(jsonLd);
  }
  jsonLd.textContent = structuredData ? JSON.stringify(structuredData) : '';
}

export function useSeo(options) {
  useEffect(() => {
    setSeo(options);
  }, [options.title, options.description, options.canonicalPath, options.noindex]);
}
