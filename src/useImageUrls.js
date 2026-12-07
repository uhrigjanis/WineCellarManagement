import { useEffect, useRef, useState } from 'react';

// Object URLs for the given stored pictures: { [imageId]: 'blob:…' }.
// Loads pictures as they appear and frees the URLs of pictures no longer needed.
export function useImageUrls(store, imageIds) {
  const [urls, setUrls] = useState({});
  const urlsRef = useRef({});
  const key = [...imageIds].sort().join('\n');

  useEffect(() => {
    const wanted = new Set(key ? key.split('\n') : []);
    let cancelled = false;

    let removed = false;
    for (const [id, url] of Object.entries(urlsRef.current)) {
      if (!wanted.has(id)) {
        URL.revokeObjectURL(url);
        delete urlsRef.current[id];
        removed = true;
      }
    }
    if (removed) setUrls({ ...urlsRef.current });

    const missing = [...wanted].filter((id) => !(id in urlsRef.current));
    if (missing.length) {
      Promise.all(missing.map((id) => store.loadImage(id).then((blob) => [id, blob], () => [id, null])))
        .then((entries) => {
          if (cancelled) return;
          for (const [id, blob] of entries) {
            if (blob && !(id in urlsRef.current)) urlsRef.current[id] = URL.createObjectURL(blob);
          }
          setUrls({ ...urlsRef.current });
        });
    }

    return () => { cancelled = true; };
  }, [store, key]);

  useEffect(() => () => {
    Object.values(urlsRef.current).forEach((url) => URL.revokeObjectURL(url));
    urlsRef.current = {};
  }, [store]);

  return urls;
}
