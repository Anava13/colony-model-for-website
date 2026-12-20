/* Shell view: picks the page's visual theme before the page draws.

   The same lesson is embedded on two websites. The embed address chooses
   the look:
     .../colony-model-for-website/                      portfolio site (default)
     .../colony-model-for-website/?theme=quantacolony   QuantaColony site

   This is a plain script, loaded in <head> before the stylesheets apply,
   so the chosen theme is in place on the first paint. It does two things:
     1. Marks <html data-theme="..."> so the theme's stylesheet rules apply.
        Every rule in styles/theme-*.css is scoped to that mark, so without
        it the page keeps the portfolio look.
     2. Loads the theme's web fonts.
   An unknown theme name is ignored. */

(function () {
  var THEMES = {
    quantacolony: {
      fonts: 'https://fonts.googleapis.com/css2?family=Russo+One&family=Raleway:wght@400;600;700&family=Anonymous+Pro&display=swap'
    }
  };
  var name = new URLSearchParams(window.location.search).get('theme');
  var theme = THEMES[name];
  if (!theme) return;
  document.documentElement.setAttribute('data-theme', name);
  var link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = theme.fonts;
  document.head.appendChild(link);
})();
