self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    event.respondWith(
      (async () => {
        const formData = await event.request.formData();
        const file = formData.get('pdf');
        if (file) {
          const cache = await caches.open('shared-pdf-cache');
          await cache.put('/shared-pdf-latest', new Response(file, {
            headers: {
              'Content-Type': 'application/pdf',
              'X-Filename': encodeURIComponent(file.name || 'Podijeljeni-dokument.pdf')
            }
          }));
        }
        const redirectUrl = url.pathname.replace(/\/share-target$/, '/?shared=1');
        return Response.redirect(redirectUrl, 303);
      })()
    );
  }
});
