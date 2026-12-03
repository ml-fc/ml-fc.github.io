// playwright-cli run-code --filename=tests/fc-card-foil-offline.browser.js
async page => {
  const context = await page.context().browser().newContext({serviceWorkers:'allow'});
  try {
    const fixture = await context.newPage();
    await fixture.goto('http://127.0.0.1:4173/manifest.json');
    const build = await fixture.evaluate(async () => {
      const {BUILD_ID} = await import('/src/config.js');
      await navigator.serviceWorker.register('/service-worker.js?b=' + BUILD_ID);
      await navigator.serviceWorker.ready;
      return BUILD_ID;
    });
    await fixture.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await fixture.goto('http://127.0.0.1:4173/#/login');
    return await fixture.evaluate(async build => {
      if (document.title !== 'Manor Lakes Soccer Club' || document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content !== 'MLSC') {
        throw new Error('Offline app shell should display the new club name');
      }
      const {fcCardSvg, drawFcCard} = await import('/src/ui/fc_card.js');
      const {cardEdition} = await import('/src/ui/fc_card_editions.js');
      const cache = await caches.open('mlfc-static-' + build);
      const manifest = await (await fetch('/manifest.json?v=' + build)).json();
      if (manifest.name !== 'Manor Lakes Soccer Club' || manifest.short_name !== 'MLSC' || manifest.id !== '/') {
        throw new Error('Offline manifest should display MLSC and keep the installed app identity');
      }
      const {displayClubName} = await import('/src/club.js');
      if (displayClubName('MLFC vs Manor Lakes Football Club') !== 'MLSC vs Manor Lakes Soccer Club') {
        throw new Error('Offline display should rebrand legacy fixtures');
      }
      for (const [kind, name] of [['BALLONDOR','Ballon d’Or'], ['goals','Golden Boot'], ['CUSTOM','Fair Play'], ['CUSTOM','Volunteer of the Year'], ['match','Player of the Match']]) {
        const card = {honours:{awards:kind === 'match' ? [] : [{kind,name,publishedAt:'2026-06-02T01:00:00Z'}], potmWins:1}};
        const edition = cardEdition(card);
        const foil = await cache.match(edition.theme.material);
        if (!foil) throw new Error(name + ' foil missing from the install cache');
        const native = await createImageBitmap(await foil.blob());
        const highDefinition = native.width >= 1100 && native.height >= 1375;
        native.close();
        if (!highDefinition) throw new Error(name + ' foil is below the native resolution target');
        const canvas = document.createElement('canvas');
        canvas.width = 300; canvas.height = 375;
        const ctx = canvas.getContext('2d',{willReadFrequently:true});
        await drawFcCard(ctx, card, 'Test Player', 0, 0, 300, 375);
        const artwork = ctx.getImageData(90, 65, 120, 95).data;
        if (ctx.getImageData(0,0,1,1).data[3]) throw new Error('Shield lost its transparent corners');

        // External images in a standalone SVG can silently disappear at PNG
        // export. Compare the actual raster to the same shield's bare undercoat.
        const undercoat = fcCardSvg(card, 'Test Player', '', edition, '');
        const url = URL.createObjectURL(new Blob([undercoat],{type:'image/svg+xml'}));
        try {
          const image = new Image(); image.src = url; await image.decode();
          ctx.clearRect(0,0,300,375); ctx.drawImage(image,0,0,300,375);
          const plain = ctx.getImageData(90, 65, 120, 95).data;
          let difference = 0;
          for (let i = 0; i < artwork.length; i += 4) {
            for (let channel = 0; channel < 3; channel++) difference += Math.abs(artwork[i+channel] - plain[i+channel]);
          }
          if (difference / (plain.length * .75) < 12) throw new Error(name + ' exported without visible foil');
        } finally { URL.revokeObjectURL(url); }
      }
      return 'PASS: new install name, legacy fixture branding and all four materials cached and visibly rendered into transparent PNG canvases offline, including a custom award.';
    }, build);
  } finally { await context.close(); }
}
