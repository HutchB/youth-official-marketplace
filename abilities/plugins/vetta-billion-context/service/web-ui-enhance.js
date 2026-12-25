(function () {
  "use strict";

  var doc = document;
  var root = doc.documentElement;
  var body = doc.body;
  if (!body) return;

  var THEME_KEY = "bili-browser-theme";
  function readTheme() {
    try {
      var query = new URLSearchParams(location.search).get("theme");
      if (query === "light" || query === "dark") return query;
    } catch (e) {}
    try {
      var saved = localStorage.getItem(THEME_KEY);
      if (saved === "light" || saved === "dark") return saved;
    } catch (e) {}
    return "dark";
  }
  function applyTheme(mode) {
    var next = mode === "light" ? "light" : "dark";
    root.setAttribute("data-mode", next);
    var buttons = doc.querySelectorAll("[data-theme-choice]");
    for (var i = 0; i < buttons.length; i += 1) {
      buttons[i].setAttribute("aria-pressed", String(buttons[i].getAttribute("data-theme-choice") === next));
    }
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
  }
  applyTheme(readTheme());
  if (body.classList.contains("embed")) return;

  function $(sel, scope) { return (scope || doc).querySelector(sel); }
  function $$(sel, scope) { return Array.prototype.slice.call((scope || doc).querySelectorAll(sel)); }
  function el(tag, cls) {
    var node = doc.createElement(tag);
    if (cls) node.className = cls;
    return node;
  }
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function icon(name, cls) {
    return '<svg class="ico' + (cls ? " " + cls : "") + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }

  var ICON_SYMBOLS = [
    '<symbol id="i-compress" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M10 22H14C16.8003 22 18.2004 22 19.27 21.455C20.2108 20.9757 20.9757 20.2108 21.455 19.27C22 18.2004 22 16.8003 22 14C22 11.1997 22 9.79961 21.455 8.73005C20.9757 7.78924 20.2108 7.02433 19.27 6.54497C18.2004 6 16.8003 6 14 6H10C7.19974 6 5.79961 6 4.73005 6.54497C3.78924 7.02433 3.02433 7.78924 2.54497 8.73005C2 9.79961 2 11.1997 2 14C2 16.8003 2 18.2004 2.54497 19.27C3.02433 20.2108 3.78924 20.9757 4.73005 21.455C5.79961 22 7.19974 22 10 22Z"/><path stroke-linejoin="round" d="M9.5 14.4L10.9286 16L14.5 12"/><path d="M21.9995 14C22.0048 13.3828 21.9993 12.7227 21.9993 12C21.9993 7.28595 21.9993 4.92893 20.5348 3.46447C19.0704 2 16.7133 2 11.9993 2C7.28525 2 4.92823 2 3.46376 3.46447C1.9993 4.92893 1.9993 7.28595 1.9993 12C1.9993 12.7199 1.99421 13.3848 1.99942 14"/></g></symbol>',
    '<symbol id="i-dashboard" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M2 2H22"/><path d="M9 10.5L10.2929 9.20711C10.6262 8.87377 10.7929 8.70711 11 8.70711C11.2071 8.70711 11.3738 8.87377 11.7071 9.20711L12.2929 9.79289C12.6262 10.1262 12.7929 10.2929 13 10.2929C13.2071 10.2929 13.3738 10.1262 13.7071 9.79289L15 8.5"/><path d="M12 21L12 17"/><path d="M10 22L12 21"/><path d="M14 22L12 21"/><path d="M20 2V10.5V10.5C20 13.5641 20 15.0962 18.9958 16.0481C17.9916 17 16.3753 17 13.1429 17H10.8571C7.62465 17 6.00841 17 5.00421 16.0481C4 15.0962 4 13.5641 4 10.5V2"/></g></symbol>',
    '<symbol id="i-sessions" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M22 12C22 17.5228 17.5228 22 12 22C10.4003 22 8.88837 21.6244 7.54753 20.9565C7.19121 20.7791 6.78393 20.72 6.39939 20.8229L4.17335 21.4185C3.20701 21.677 2.32295 20.793 2.58151 19.8267L3.17712 17.6006C3.28001 17.2161 3.22094 16.8088 3.04346 16.4525C2.37562 15.1116 2 13.5997 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"/><path stroke-linejoin="round" d="M8 12H8.009M11.991 12H12M15.991 12H16"/></g></symbol>',
    '<symbol id="i-settings" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><circle cx="12" cy="12" r="3"/><path d="M12.0005 2C12.9324 2 13.3983 2 13.7658 2.15224C14.2559 2.35523 14.6452 2.74458 14.8482 3.23463C14.9409 3.45833 14.9772 3.71848 14.9914 4.09794C15.0122 4.65566 15.2982 5.17191 15.7816 5.45096C16.2649 5.73002 16.855 5.71959 17.3484 5.4588C17.6841 5.28136 17.9276 5.18269 18.1676 5.15109C18.6935 5.08185 19.2254 5.22436 19.6462 5.54727C19.9618 5.78945 20.1948 6.19297 20.6607 7C21.1267 7.80703 21.3596 8.21055 21.4116 8.60497C21.4808 9.13087 21.3383 9.66273 21.0154 10.0835C20.868 10.2757 20.6608 10.4371 20.3392 10.6392C19.8667 10.9361 19.5626 11.4418 19.5626 11.9999C19.5626 12.558 19.8666 13.0639 20.3392 13.3608C20.6607 13.5628 20.8679 13.7243 21.0153 13.9164C21.3382 14.3372 21.4807 14.8691 21.4115 15.395C21.3595 15.7894 21.1266 16.1929 20.6606 16.9999C20.1947 17.807 19.9617 18.2105 19.6461 18.4527C19.2253 18.7756 18.6934 18.9181 18.1675 18.8488C17.9275 18.8172 17.6841 18.7186 17.3484 18.5412C16.8549 18.2804 16.2648 18.2699 15.7815 18.549C15.2982 18.8281 15.0122 19.3443 14.9914 19.902C14.9772 20.2815 14.9409 20.5417 14.8482 20.7654C14.6452 21.2554 14.2559 21.6448 13.7658 21.8478C13.3983 22 12.9324 22 12.0005 22C11.0686 22 10.6027 22 10.2351 21.8478C9.74505 21.6448 9.35571 21.2554 9.15272 20.7654C9.06006 20.5417 9.0238 20.2815 9.0096 19.9021C8.98874 19.3443 8.70273 18.8281 8.21939 18.549C7.73605 18.27 7.14596 18.2804 6.65253 18.5412C6.31681 18.7186 6.07338 18.8173 5.83333 18.8489C5.30743 18.9181 4.77557 18.7756 4.35475 18.4527C4.03913 18.2106 3.80616 17.807 3.34022 17C2.87428 16.193 2.64131 15.7894 2.58938 15.395C2.52015 14.8691 2.66266 14.3373 2.98557 13.9165C3.13297 13.7244 3.34013 13.5629 3.66167 13.3608C4.13424 13.0639 4.43832 12.5581 4.43835 12C4.43838 11.4419 4.13429 10.936 3.66167 10.639C3.34019 10.437 3.13305 10.2756 2.98566 10.0835C2.66276 9.66266 2.52025 9.1308 2.58948 8.60491C2.64141 8.21048 2.87438 7.80697 3.34032 6.99993C3.80626 6.1929 4.03923 5.78938 4.35485 5.5472C4.77567 5.22429 5.30753 5.08178 5.83342 5.15102C6.07349 5.18262 6.31693 5.2813 6.65268 5.45876C7.14608 5.71954 7.73612 5.72996 8.21943 5.45093C8.70274 5.17189 8.98875 4.65568 9.0096 4.09799C9.02379 3.7185 9.06005 3.45834 9.15272 3.23463C9.35571 2.74458 9.74505 2.35523 10.2351 2.15224C10.6027 2 11.0686 2 12.0005 2Z"/></g></symbol>',
    '<symbol id="i-link" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M10.0464 14C8.54044 12.4882 8.67609 9.90087 10.3494 8.22108L15.197 3.35462C16.8703 1.67483 19.4476 1.53865 20.9536 3.05046C22.4596 4.56228 22.3239 7.14956 20.6506 8.82935L18.2268 11.2626"/><path d="M13.9536 10C15.4596 11.5118 15.3239 14.0991 13.6506 15.7789L11.2268 18.2121L8.80299 20.6454C7.12969 22.3252 4.55237 22.4613 3.0464 20.9495C1.54043 19.4377 1.67609 16.8504 3.34939 15.1706L5.77323 12.7373"/></g></symbol>',
    '<symbol id="i-doc" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M11 22H13C16.7712 22 18.6569 22 19.8284 20.8284C21 19.6569 21 17.7712 21 14V10C21 6.22876 21 4.34315 19.8284 3.17157C18.6569 2 16.7712 2 13 2H11C7.22876 2 5.34315 2 4.17157 3.17157C3 4.34315 3 6.22876 3 10V14C3 17.7712 3 19.6569 4.17157 20.8284C5.34315 22 7.22876 22 11 22Z"/><path d="M8 12H16"/><path d="M8 8H16"/><path d="M8 16H13"/></g></symbol>',
    '<symbol id="i-updates" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path stroke-linejoin="round" d="M7.37767 12.5556L7.37767 11.6296C7.37767 9.07276 9.46677 7 12.0438 7C13.4046 7 14.6294 7.57797 15.4823 8.5M6.00011 11L7.37767 12.5556L9.00011 11"/><path stroke-linejoin="round" d="M16.6188 11.4445V12.3704C16.6188 14.9273 14.5217 17 11.9349 17C10.5778 17 9.3555 16.4296 8.50006 15.5181M18.0001 12.9991L16.6188 11.4445L15.0001 12.9991"/><circle cx="12" cy="12" r="10"/></g></symbol>',
    '<symbol id="i-blog" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M9 22H15C17.8284 22 19.2426 22 20.1213 21.1213C21 20.2426 21 18.8284 21 16V8C21 5.17157 21 3.75736 20.1213 2.87868C19.2426 2 17.8284 2 15 2H9C6.17157 2 4.75736 2 3.87868 2.87868C3 3.75736 3 5.17157 3 8V16C3 18.8284 3 20.2426 3.87868 21.1213C4.75736 22 6.17157 22 9 22Z"/><path d="M8 2.5V22"/><path d="M2 12H4"/><path d="M2 16H4"/><path d="M2 8H4"/><path d="M11.5 6.5H16.5"/><path d="M11.5 10H16.5"/></g></symbol>',
    '<symbol id="i-saved" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M11.2274 8.56885L9.21236 10.1735C8.36695 10.8468 7.94424 11.1834 8.02675 11.5592C8.02812 11.5654 8.02958 11.5716 8.03114 11.5778C8.12514 11.9514 8.66096 12.0949 9.73259 12.3821C10.3281 12.5416 10.6259 12.6214 10.7656 12.8471L10.7727 12.859C10.9075 13.0874 10.8308 13.3735 10.6775 13.9457L10.6374 14.0952C10.2123 15.6816 9.99979 16.4748 10.4091 16.7309C10.8185 16.9871 11.4697 16.4684 12.7723 15.4312L14.7873 13.8266C15.6327 13.1533 16.0554 12.8167 15.9729 12.4409C15.9716 12.4346 15.9701 12.4284 15.9686 12.4222C15.8746 12.0487 15.3387 11.9051 14.2671 11.618C13.6716 11.4584 13.3738 11.3787 13.2341 11.153L13.227 11.1411C13.0922 10.9126 13.1689 10.6266 13.3222 10.0544L13.3623 9.90481C13.7873 8.31846 13.9999 7.52528 13.5905 7.26913C13.1812 7.01298 12.5299 7.5316 11.2274 8.56885Z"/><path d="M12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22Z"/></g></symbol>',
    '<symbol id="i-cache" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M16.2127 10.8085L19.0212 9.68508C21.0071 8.89073 22 8.49355 22 8C22 7.50645 21.0071 7.10927 19.0212 6.31492L16.2127 5.19153C14.2268 4.39718 13.2339 4 12 4C10.7661 4 9.77318 4.39718 7.7873 5.19153L4.97883 6.31492C2.99294 7.10927 2 7.50645 2 8C2 8.49355 2.99294 8.89073 4.97883 9.68508L7.7873 10.8085C9.77318 11.6028 10.7661 12 12 12C13.2339 12 14.2268 11.6028 16.2127 10.8085Z"/><path d="M22 12C22 12 21.0071 12.8907 19.0212 13.6851L16.2127 14.8085C14.2268 15.6028 13.2339 16 12 16C10.7661 16 9.77318 15.6028 7.7873 14.8085L4.97883 13.6851C2.99294 12.8907 2 12 2 12"/><path d="M22 16C22 16 21.0071 16.8907 19.0212 17.6851L16.2127 18.8085C14.2268 19.6028 13.2339 20 12 20C10.7661 20 9.77318 19.6028 7.7873 18.8085L4.97883 17.6851C2.99294 16.8907 2 16 2 16"/></g></symbol>',
    '<symbol id="i-folds" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M13 21.9994C17.055 21.9921 19.1785 21.8926 20.5355 20.5355C22 19.0711 22 16.714 22 12C22 7.28595 22 4.92893 20.5355 3.46447C19.071 2 16.714 2 12 2C7.28593 2 4.9289 2 3.46444 3.46447C2.10741 4.8215 2.00785 6.94493 2.00055 11"/><path stroke-linejoin="round" d="M17 7L12 12M12 8.25V12H15.75"/><path d="M6 22C4.11438 22 3.17157 22 2.58579 21.4142C2 20.8284 2 19.8856 2 18C2 16.1144 2 15.1716 2.58579 14.5858C3.17157 14 4.11438 14 6 14C7.88562 14 8.82843 14 9.41421 14.5858C10 15.1716 10 16.1144 10 18C10 19.8856 10 20.8284 9.41421 21.4142C8.82843 22 7.88562 22 6 22Z"/></g></symbol>',
    '<symbol id="i-requests" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path stroke-linejoin="round" d="M17 12L10 12M13 9L10 12L13 15"/><path d="M7 16V8"/><path d="M12 22C7.28595 22 4.92893 22 3.46447 20.5355C2 19.0711 2 16.714 2 12C2 7.28595 2 4.92893 3.46447 3.46447C4.92893 2 7.28595 2 12 2C16.714 2 19.0711 2 20.5355 3.46447C22 4.92893 22 7.28595 22 12C22 16.714 22 19.0711 20.5355 20.5355C19.0711 22 16.714 22 12 22Z"/></g></symbol>',
    '<symbol id="i-server" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M2 11C2 7.22876 2 5.34315 3.17157 4.17157C4.34315 3 6.22876 3 10 3H14C17.7712 3 19.6569 3 20.8284 4.17157C22 5.34315 22 7.22876 22 11V13C22 16.7712 22 18.6569 20.8284 19.8284C19.6569 21 17.7712 21 14 21H10C6.22876 21 4.34315 21 3.17157 19.8284C2 18.6569 2 16.7712 2 13V11Z"/><path d="M2 12H22"/><path d="M13.5 16.5H18"/><path d="M13.5 7.5L18 7.5"/><path d="M6 17.5L6 15.5"/><path d="M6 8.5L6 6.5"/><path d="M9 17.5L9 15.5"/><path d="M9 8.5L9 6.5"/></g></symbol>',
    '<symbol id="i-copy" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M12 22H15C17.8284 22 19.2426 22 20.1213 21.1213C21 20.2426 21 18.8284 21 16V11C21 8.17157 21 6.75736 20.1213 5.87868C19.2426 5 17.8284 5 15 5H12C9.17157 5 7.75736 5 6.87868 5.87868C6 6.75736 6 8.17157 6 11V16C6 18.8284 6 20.2426 6.87868 21.1213C7.75736 22 9.17157 22 12 22Z"/><path d="M6 19C4.34315 19 3 17.6569 3 16V10C3 6.22876 3 4.34315 4.17157 3.17157C5.34315 2 7.22876 2 11 2H15C16.6569 2 18 3.34315 18 5"/></g></symbol>',
    '<symbol id="i-arrow-right" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 5L15 12L9 19"/></symbol>',
    '<symbol id="i-arrow-left" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M15 5L9 12L15 19"/></symbol>',
    '<symbol id="i-sun" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><circle cx="12" cy="12" r="6"/><path d="M12 2V3"/><path d="M12 21V22"/><path d="M22 12L21 12"/><path d="M3 12L2 12"/><path d="M19.0703 4.9292L18.6775 5.32204"/><path d="M5.32227 18.6782L4.92943 19.0711"/><path d="M19.0703 19.0708L18.6775 18.678"/><path d="M5.32227 5.32178L4.92943 4.92894"/></g></symbol>',
    '<symbol id="i-moon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 22C17.5228 22 22 17.5228 22 12C22 11.5373 21.3065 11.4608 21.0672 11.8568C19.9289 13.7406 17.8615 15 15.5 15C11.9101 15 9 12.0899 9 8.5C9 6.13845 10.2594 4.07105 12.1432 2.93276C12.5392 2.69347 12.4627 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z"/></symbol>',
    '<symbol id="i-refresh" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path d="M3.67981 13L3.67981 11.3333C3.67981 6.73096 7.4402 3 12.0789 3C15.1178 3 17.7799 4.60136 19.2545 7M2 11.3333L3.67981 13L5.35962 11.3333"/><path d="M20.3139 11V12.6667C20.3139 17.269 16.5391 21 11.8827 21C8.83213 21 6.15995 19.3986 4.67969 17M22.0001 12.6667L20.3139 11L18.6277 12.6667"/></g></symbol>',
    '<symbol id="i-check" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path stroke-linejoin="round" d="M8.5 12.5L10.5 14.5L15.5 9.5"/></g></symbol>',
    '<symbol id="i-warn" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M11.6363 21H12.3637C17.7864 21 20.4978 21 21.5937 19.428C22.6897 17.856 21.4771 15.7061 19.0519 11.4063L18.6883 10.7615C15.7699 5.58716 14.3107 3 12 3C9.68925 3 8.23007 5.58716 5.31171 10.7615L4.94805 11.4063C2.52291 15.7061 1.31034 17.856 2.40626 19.428C3.50217 21 6.21356 21 11.6363 21Z"/><path d="M12 8V13"/><path stroke-linejoin="round" d="M12 16H12.0001"/></g></symbol>',
    '<symbol id="i-clock" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path stroke-linejoin="round" d="M12 8V12L14.5 14.5"/></g></symbol>',
    '<symbol id="i-money" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path d="M12 17V17.5V18"/><path d="M12 6V6.5V7"/><path d="M15 9.5C15 8.11929 13.6569 7 12 7C10.3431 7 9 8.11929 9 9.5C9 10.8807 10.3431 12 12 12C13.6569 12 15 13.1193 15 14.5C15 15.8807 13.6569 17 12 17C10.3431 17 9 15.8807 9 14.5"/></g></symbol>',
    '<symbol id="i-graph" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M12 22C7.28595 22 4.92893 22 3.46447 20.5355C2 19.0711 2 16.714 2 12C2 7.28595 2 4.92893 3.46447 3.46447C4.92893 2 7.28595 2 12 2C16.714 2 19.0711 2 20.5355 3.46447C22 4.92893 22 7.28595 22 12C22 16.714 22 19.0711 20.5355 20.5355C19.0711 22 16.714 22 12 22Z"/><path stroke-linejoin="round" d="M7 14L9.29289 11.7071C9.68342 11.3166 10.3166 11.3166 10.7071 11.7071L12.2929 13.2929C12.6834 13.6834 13.3166 13.6834 13.7071 13.2929L17 10M14.5 10H17V12.5"/></g></symbol>',
    '<symbol id="i-arrow-up" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 20L12 4M6 10L12 4L18 10"/></symbol>',
    '<symbol id="i-doc-add" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M18.18 8.03933L18.6435 7.57589C19.4113 6.80804 20.6563 6.80804 21.4241 7.57589C22.192 8.34374 22.192 9.58868 21.4241 10.3565L20.9607 10.82M18.18 8.03933C18.18 8.03933 18.238 9.02414 19.1069 9.89309C19.9759 10.762 20.9607 10.82 20.9607 10.82M20.9607 10.82L16.7001 15.0806C16.4115 15.3692 16.2672 15.5135 16.1081 15.6376C15.9204 15.7839 15.7173 15.9094 15.5025 16.0118C15.3203 16.0986 15.1268 16.1632 14.7396 16.2922L13.5 16.7054L13.099 16.8391C12.5074 17.0363 12.2973 16.9867 12.1553 16.8447C12.0133 16.7027 11.9637 16.4926 12.0272 16.3021L12.1609 15.901L12.2946 15.5L12.7078 14.2604C12.8368 13.8732 12.9014 13.6797 12.9882 13.4975C13.0906 13.2827 13.2161 13.0796 13.3624 12.8919C13.4865 12.7328 13.6308 12.5885 13.9194 12.2999L18.18 8.03933M13.099 16.8391L12.1609 15.901"/><path d="M8 13H10.5"/><path d="M8 9H14.5"/><path d="M8 17H9.5"/><path d="M19.8284 3.17157C18.6569 2 16.7712 2 13 2H11C7.22876 2 5.34315 2 4.17157 3.17157C3 4.34315 3 6.22876 3 10V14C3 17.7712 3 19.6569 4.17157 20.8284C5.34315 22 7.22876 22 11 22H13C16.7712 22 18.6569 22 19.8284 20.8284C20.7715 19.8853 20.9554 18.4796 20.9913 16"/></g></symbol>',
    '<symbol id="i-close" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M19.0068 5L5.00684 19"/><path d="M19 19L5 5"/></g></symbol>'
  ];
  var sprite = el("div");
  sprite.id = "bc-icon-sprite";
  sprite.setAttribute("aria-hidden", "true");
  sprite.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
  sprite.innerHTML = '<svg width="0" height="0" focusable="false" aria-hidden="true">' + ICON_SYMBOLS.join("") + "</svg>";
  body.insertBefore(sprite, body.firstChild);

  function copyText(text) {
    var ok = false;
    try {
      var ta = doc.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      ta.style.opacity = "0";
      body.appendChild(ta);
      ta.select();
      ok = doc.execCommand("copy");
      ta.remove();
    } catch (e) { ok = false; }
    if (!ok && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () {});
      return true;
    }
    return ok;
  }
  function showToast(message, tone) {
    var host = doc.getElementById("toast-host");
    if (!host) return;
    var t = el("div", "toast " + (tone === "err" ? "err" : "ok"));
    t.textContent = message;
    host.appendChild(t);
    setTimeout(function () {
      t.style.opacity = "0";
      t.style.transition = "opacity .18s ease";
      setTimeout(function () { t.remove(); }, 220);
    }, 2200);
  }

  var originalHeader = $("body > .topbar");
  var originalMain = $("body > main");
  if (!originalMain) return;
  var brandEl = originalHeader ? $(".brand", originalHeader) : null;
  var versionText = brandEl && $(".ver", brandEl) ? $(".ver", brandEl).textContent.trim() : "";
  var navLinks = $$('a[data-nav]', originalHeader || doc);
  var linkByKey = {};
  navLinks.forEach(function (a) { linkByKey[a.getAttribute("data-nav")] = a; });

  var app = el("div", "bc-app");
  var sidebar = el("aside", "bc-sidebar");
  sidebar.setAttribute("aria-label", "主导航侧栏");
  sidebar.innerHTML =
    '<div class="bc-brand">' +
      '<span class="bc-brand-mark">' + icon("compress") + "</span>" +
      '<div class="bc-brand-text">' +
        '<div class="bc-brand-row"><strong>Billion Context</strong><span class="bc-state-pill"><i></i>运行中</span></div>' +
        "<p>本地代理 · 长对话自动压缩</p>" +
      "</div>" +
    "</div>" +
    '<nav class="nav" aria-label="主导航"></nav>' +
    '<div class="bc-side-foot">' +
      '<div class="bc-side-service">' +
        '<div class="bc-side-service-head">' + icon("server") + '<span>本地服务</span><span class="dot"></span></div>' +
        '<code id="bc-origin"></code>' +
        '<button class="bc-pill" id="bc-copy-origin" type="button">' + icon("copy") + "<span>复制地址</span></button>" +
      "</div>" +
      '<div class="bc-side-meta"><span id="bc-version"></span></div>' +
    "</div>";

  var nav = $(".nav", sidebar);
  var NAV_ICONS = { overview: "dashboard", sessions: "sessions", config: "settings", connect: "link", logs: "doc", updates: "updates", blog: "blog" };
  var NAV_GROUPS = [
    { label: "工作台", keys: ["overview", "sessions", "config", "connect"] },
    { label: "诊断与说明", keys: ["logs", "updates", "blog"] }
  ];
  NAV_GROUPS.forEach(function (group) {
    var wrap = el("div", "nav-group");
    var label = el("span", "nav-label");
    label.textContent = group.label;
    wrap.appendChild(label);
    group.keys.forEach(function (key) {
      var a = linkByKey[key];
      if (!a) return;
      var i18nKey = a.getAttribute("data-i18n");
      var text = a.textContent.trim();
      a.removeAttribute("data-i18n");
      a.classList.add("nav-item");
      a.innerHTML = icon(NAV_ICONS[key] || "doc") + '<span class="nav-text"' + (i18nKey ? ' data-i18n="' + i18nKey + '"' : "") + ">" + esc(text) + "</span>" + (key === "sessions" ? '<span class="bc-nav-badge" id="bc-nav-sessions-count" hidden></span>' : "");
      wrap.appendChild(a);
    });
    nav.appendChild(wrap);
  });

  var originText = location.origin;
  var originEl = $("#bc-origin", sidebar);
  if (originEl) originEl.textContent = originText;
  var copyOriginBtn = $("#bc-copy-origin", sidebar);
  if (copyOriginBtn) {
    copyOriginBtn.addEventListener("click", function () {
      var ok = copyText(originText);
      showToast(ok ? "已复制服务地址" : "复制失败，请手动选择地址", ok ? "ok" : "err");
    });
  }
  var versionEl = $("#bc-version", sidebar);
  if (versionEl) versionEl.textContent = versionText || "";
  var forkLink = originalHeader ? $(".fork-link", originalHeader) : null;
  if (forkLink) {
    var meta = $(".bc-side-meta", sidebar);
    if (meta) meta.appendChild(forkLink);
  }

  var mainCol = el("div", "bc-main");
  var topbar = el("header", "bc-topbar");
  topbar.innerHTML =
    '<div class="bc-page-title"><h1 id="bc-page-title"></h1><p id="bc-page-sub"></p></div>' +
    '<div class="bc-topbar-actions"></div>';
  var topActions = $(".bc-topbar-actions", topbar);

  var refreshBtn = el("button", "bc-pill");
  refreshBtn.type = "button";
  refreshBtn.title = "刷新当前页面数据";
  refreshBtn.innerHTML = icon("refresh") + "<span>刷新</span>";
  refreshBtn.addEventListener("click", function () {
    refreshBtn.disabled = true;
    try { window.dispatchEvent(new Event("hashchange")); } catch (e) {}
    setTimeout(function () { refreshBtn.disabled = false; }, 700);
  });
  topActions.appendChild(refreshBtn);

  var langToggle = doc.getElementById("language-toggle");
  if (langToggle) topActions.appendChild(langToggle);

  var themeSeg = el("div", "bc-theme-seg");
  themeSeg.setAttribute("role", "group");
  themeSeg.setAttribute("aria-label", "外观切换");
  themeSeg.innerHTML =
    '<button type="button" data-theme-choice="dark" aria-pressed="true">' + icon("moon") + "深色</button>" +
    '<button type="button" data-theme-choice="light" aria-pressed="false">' + icon("sun") + "浅色</button>";
  topActions.appendChild(themeSeg);
  $$("[data-theme-choice]", themeSeg).forEach(function (btn) {
    btn.addEventListener("click", function () { applyTheme(btn.getAttribute("data-theme-choice")); });
  });
  applyTheme(readTheme());

  function syncTopbarHeight() {
    var h = Math.max(0, Math.round(topbar.getBoundingClientRect().height));
    if (h > 0) doc.documentElement.style.setProperty("--bc-topbar-h", h + "px");
  }
  syncTopbarHeight();
  window.addEventListener("resize", syncTopbarHeight);
  if (window.ResizeObserver) {
    try { new ResizeObserver(syncTopbarHeight).observe(topbar); } catch (e) {}
  }

  var banners = el("div", "bc-banners");
  $$("body > .banner, body > #notices-banner-region").forEach(function (node) { banners.appendChild(node); });

  body.insertBefore(app, body.firstChild);
  app.appendChild(sidebar);
  app.appendChild(mainCol);
  mainCol.appendChild(topbar);
  mainCol.appendChild(banners);
  mainCol.appendChild(originalMain);
  body.classList.add("bc-enhanced");
  if (originalHeader) originalHeader.remove();

  /* Move the sessions filter toolbar out of the hidden page head into the page flow. */
  var listView = doc.getElementById("sessions-list-view");
  if (listView) {
    var toolbar = $(".ses-toolbar", listView);
    var metaRow = $(".ses-meta", listView);
    if (toolbar && metaRow && toolbar.parentNode !== listView) {
      toolbar.classList.add("bc-toolbar-card");
      listView.insertBefore(toolbar, metaRow);
    }
  }

  /* Overview: iconography, a hero tile, and a wrapping panel row that fills the last line. */
  var STAT_ICONS = {
    "st-sessions": "sessions",
    "st-reqs": "requests",
    "st-gross": "saved",
    "st-netsaved": "saved",
    "st-payback": "clock",
    "st-hitpct": "cache",
    "st-input": "doc",
    "st-cached": "cache",
    "st-output": "arrow-up",
    "st-spend": "money"
  };
  function decorateStats() {
    Object.keys(STAT_ICONS).forEach(function (id) {
      var value = doc.getElementById(id);
      if (!value) return;
      var stat = value.closest ? value.closest(".stat") : null;
      if (!stat) return;
      if (id === "st-netsaved") stat.classList.add("bc-hero-stat");
      if (stat.getAttribute("data-bc-decorated") === "1") return;
      stat.setAttribute("data-bc-decorated", "1");
      var key = stat.querySelector(".k");
      if (key && !key.querySelector("svg")) key.insertAdjacentHTML("afterbegin", icon(STAT_ICONS[id]));
      if (id === "st-hitpct") {
        var meter = el("div", "bc-stat-meter");
        meter.innerHTML = "<i></i>";
        var sub = stat.querySelector(".s");
        if (sub && sub.parentNode === stat) stat.insertBefore(meter, sub);
        else stat.appendChild(meter);
      }
    });
    var hit = doc.getElementById("st-hitpct");
    if (hit) {
      var raw = String(hit.textContent || "");
      var digits = "";
      for (var i = 0; i < raw.length; i += 1) {
        var ch = raw.charAt(i);
        if ((ch >= "0" && ch <= "9") || ch === ".") digits += ch;
        else if (digits) break;
      }
      var pct = digits ? Math.max(0, Math.min(100, Number(digits))) : 0;
      var bar = hit.closest ? hit.closest(".stat") : null;
      if (bar) {
        var fill = bar.querySelector(".bc-stat-meter > i");
        if (fill) fill.style.width = pct + "%";
      }
    }
  }
  decorateStats();

  var overview = doc.getElementById("page-overview");
  if (overview) {
    var cards = $$(".card", overview);
    if (cards.length >= 3) {
      var row = el("div", "bc-panel-row");
      cards.forEach(function (card, index) {
        if (index === cards.length - 1) card.classList.add("bc-panel-wide");
        row.appendChild(card);
      });
      $$(":scope > div", overview).forEach(function (block) {
        if (block === row) return;
        if (block.children.length === 0 && !block.textContent.trim()) block.remove();
      });
      overview.appendChild(row);
    }
  }

  function currentPage() {
    var pages = ["overview", "sessions", "config", "logs", "updates", "connect", "blog"];
    for (var i = 0; i < pages.length; i += 1) {
      var page = doc.getElementById("page-" + pages[i]);
      if (page && !page.hidden) return pages[i];
    }
    return "overview";
  }
  function pageHeading(pageName) {
    if (pageName === "sessions") {
      var detail = doc.getElementById("session-detail-view");
      if (detail && !detail.hidden) {
        var dh = $(".page-head h1", detail);
        var ds = $(".page-head .sub", detail);
        if (dh) return [dh.textContent.trim(), ds ? ds.textContent.trim() : ""];
      }
      var lh = $("#sessions-list-view .page-head h1");
      var ls = $("#sessions-list-view .page-head .sub");
      if (lh) return [lh.textContent.trim(), ls ? ls.textContent.trim() : ""];
    }
    var page = doc.getElementById("page-" + pageName);
    if (!page) return ["", ""];
    var h = $(".page-head h1", page);
    var sub = $(".page-head .sub", page);
    return [h ? h.textContent.trim() : "", sub ? sub.textContent.trim() : ""];
  }
  /* Sessions table: the 13 columns use fixed widths and wrap their content so
     the whole row is readable inside the card. Column dragging is disabled:
     any previously resized state is reset to these widths. */
  var TABLE_WIDTHS = [null, 96, 64, 120, 44, 60, 56, 66, 104, 52, 52, 32, 54];
  function tuneTableColumns() {
    $$(".twide table.data").forEach(function (table) {
      if (!table.classList.contains("columns-resized")) {
        if (table.getAttribute("data-bc-cols") !== "1") {
          var cols = $$("colgroup col", table);
          if (cols.length >= TABLE_WIDTHS.length) {
            TABLE_WIDTHS.forEach(function (width, index) {
              if (width) cols[index].style.width = width + "px";
            });
            table.setAttribute("data-bc-cols", "1");
          }
        }
      } else {
        table.classList.remove("columns-resized");
        table.style.width = "";
        table.style.minWidth = "";
        table.removeAttribute("data-bc-cols");
        var cols = $$("colgroup col", table);
        if (cols.length >= TABLE_WIDTHS.length) {
          TABLE_WIDTHS.forEach(function (width, index) {
            if (width) cols[index].style.width = width + "px";
          });
        }
        table.setAttribute("data-bc-cols", "1");
      }
    });
  }

  /* Config quick fields arrive as one flat list of inline-styled rows.
     Classify each row so the stylesheet can render it as a settings item. */
  function decorateQuickFields() {
    var wrap = doc.getElementById("quick-fields");
    if (!wrap) return;
    if (wrap.style.display !== "grid") {
      wrap.style.display = "grid";
      wrap.style.gridTemplateColumns = "minmax(0, 1fr)";
      wrap.style.gap = "10px";
    }
    Array.prototype.forEach.call(wrap.children, function (row) {
      if (row.nodeType !== 1 || row.hidden) return;
      if (row.classList.contains("bc-cfg-group")) return;
      if (row.getAttribute("data-bc-row") === "1") return;
      var text = (row.textContent || "").trim();
      var controls = row.querySelectorAll("input,select,textarea,button");
      if (!text && controls.length === 0) { row.hidden = true; return; }
      row.setAttribute("data-bc-row", "1");
      var styleAttr = row.getAttribute("style") || "";
      var buttons = row.querySelectorAll("button").length;
      if (row.querySelector('input[type="checkbox"]')) row.classList.add("bc-set-toggle");
      else if (row.querySelector(".editor, textarea")) row.classList.add("bc-set-stack");
      else if (row.querySelector("#quick-tiers-t1")) row.classList.add("bc-set-stack");
      else if (buttons >= 2 && row.querySelector("label")) row.classList.add("bc-set-num");
      else if (buttons >= 2 && !row.querySelector("label")) row.classList.add("bc-set-block");
      else if (styleAttr.indexOf("font-size: 12px") >= 0 || styleAttr.indexOf("font-size:12px") >= 0) row.classList.add("bc-set-hint");
      else if (row.querySelector("select, .field-input") || row.querySelector('input[type="number"]') || buttons > 0) row.classList.add("bc-set-row");
      else row.classList.add("bc-set-hint");
    });
    ["save-quick", "save-summary", "save-pricing", "save-file"].forEach(function (id) {
      var save = doc.getElementById(id);
      if (save && save.parentNode) save.parentNode.classList.add("bc-form-actions");
    });
  }

  /* Logs: split the single inline filter row into a filter row and a status/actions row. */
  function decorateLogs() {
    var search = doc.getElementById("log-search");
    if (!search) return;
    if (search.closest(".bc-log-bar")) return;
    var bar = search.parentNode;
    if (!bar) return;
    bar.setAttribute("data-bc-bar", "1");
    bar.className = "bc-log-bar";
    bar.style.display = "block";
    bar.style.marginBottom = "12px";
    var mainRow = el("div", "bc-log-bar-main");
    var footRow = el("div", "bc-log-bar-foot");
    Array.prototype.slice.call(bar.children).forEach(function (node) {
      var id = node.id;
      if (id === "log-count" || id === "log-dl" || id === "log-dl-all") footRow.appendChild(node);
      else mainRow.appendChild(node);
    });
    bar.appendChild(mainRow);
    bar.appendChild(footRow);
    $$("label", mainRow).forEach(function (label) {
      label.classList.add("bc-log-toggle");
      label.removeAttribute("style");
    });
    var lines = doc.getElementById("log-lines");
    if (lines) lines.classList.add("bc-log-select");
  }

  /* Config page: split the flat quick-fields list into labelled groups and add a
     sticky jump bar. Rows are moved, never cloned, so vendor listeners survive. */
  var CFG_BASIC_IDS = {
    "quick-debug": 1, "quick-pt": 1, "quick-imgrescale": 1,
    "quick-dsh-ctxtab": 1, "quick-dsh-ctxtab-label": 1
  };
  var CFG_NETWORK_IDS = { "quick-pck": 1, "quick-wm": 1, "quick-mitm": 1 };
  var CFG_SECTIONS = [
    ["cfg-sec-basic", "基础设置", "调试、透传与客户端显示"],
    ["cfg-sec-compress", "压缩与上下文", "提示词包、阈值、保护规则"],
    ["cfg-sec-network", "路由与网络", "prompt_cache_key、增量解析、MITM"]
  ];
  function rowControlId(row) {
    if (row.id) return row.id;
    var labelled = row.querySelector("label[for]");
    if (labelled) return labelled.getAttribute("for") || "";
    var first = row.querySelector("input[id],select[id],textarea[id]");
    return first ? first.id : "";
  }
  function decorateConfig() {
    var page = doc.getElementById("page-config");
    var quick = doc.getElementById("card-quick");
    if (!page || !quick) return;
    var wrap = doc.getElementById("quick-fields");
    if (!wrap) return;
    if (!wrap.querySelector(".bc-cfg-group")) {
      var buckets = { "cfg-sec-basic": [], "cfg-sec-compress": [], "cfg-sec-network": [] };
      var current = "cfg-sec-compress";
      Array.prototype.slice.call(wrap.children).forEach(function (row) {
        if (row.classList.contains("bc-cfg-group") || row.classList.contains("bc-cfg-section")) return;
        var rid = rowControlId(row);
        if (CFG_BASIC_IDS[rid]) { buckets["cfg-sec-basic"].push(row); current = "cfg-sec-basic"; return; }
        if (CFG_NETWORK_IDS[rid] || (row.tagName === "A" && row.getAttribute("href"))) {
          buckets["cfg-sec-network"].push(row); current = "cfg-sec-network"; return;
        }
        if (row.classList.contains("bc-set-hint")) { buckets[current].push(row); return; }
        buckets["cfg-sec-compress"].push(row); current = "cfg-sec-compress";
      });
      CFG_SECTIONS.forEach(function (spec) {
        var rows = buckets[spec[0]];
        if (!rows || rows.length === 0) return;
        var group = el("div", "bc-cfg-group");
        group.id = spec[0];
        var head = el("div", "bc-cfg-section");
        head.appendChild(doc.createTextNode(spec[1]));
        var sub = el("span", "bc-cfg-section-sub");
        sub.textContent = spec[2];
        head.appendChild(sub);
        group.appendChild(head);
        rows.forEach(function (row) { group.appendChild(row); });
        wrap.appendChild(group);
      });
    }
    if (!$(".bc-cfg-nav", page)) {
      var nav = el("nav", "bc-cfg-nav");
      nav.setAttribute("aria-label", "配置分区");
      var targets = [
        ["cfg-sec-basic", "基础设置"],
        ["cfg-sec-compress", "压缩与上下文"],
        ["cfg-sec-network", "路由与网络"],
        ["summary-settings", "摘要服务"],
        ["card-pricing", "计费单价"],
        ["card-file", "原始 JSON"]
      ];
      function markActive(id) {
        $$("[data-cfg-jump]", nav).forEach(function (b) {
          if (b.getAttribute("data-cfg-jump") === id) b.setAttribute("aria-current", "true");
          else b.removeAttribute("aria-current");
        });
      }
      targets.forEach(function (item) {
        var b = el("button", "");
        b.type = "button";
        b.setAttribute("data-cfg-jump", item[0]);
        b.textContent = item[1];
        b.addEventListener("click", function () {
          var target = doc.getElementById(item[0]);
          if (target && target.scrollIntoView) target.scrollIntoView({ behavior: "smooth", block: "start" });
          markActive(item[0]);
        });
        nav.appendChild(b);
      });
      quick.parentNode.insertBefore(nav, quick);
      markActive("cfg-sec-basic");
    }
  }

  function enhancePages() {
    tuneTableColumns();
    decorateQuickFields();
    decorateConfig();
    decorateLogs();
  }

  var titleNode = doc.getElementById("bc-page-title");
  var subNode = doc.getElementById("bc-page-sub");
  var sessionsBadge = doc.getElementById("bc-nav-sessions-count");
  function syncShell() {
    syncTopbarHeight();
    var name = currentPage();
    var heading = pageHeading(name);
    if (titleNode && titleNode.textContent !== heading[0]) titleNode.textContent = heading[0];
    if (subNode && subNode.textContent !== heading[1]) subNode.textContent = heading[1];
    $$('a[data-nav]').forEach(function (a) {
      var active = a.getAttribute("data-nav") === name || (name === "sessions" && a.getAttribute("data-nav") === "sessions");
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    if (sessionsBadge) {
      var total = doc.getElementById("st-sessions");
      var text = total ? String(total.textContent || "").trim() : "";
      if (/^[0-9][0-9,]*$/.test(text)) {
        sessionsBadge.hidden = false;
        sessionsBadge.textContent = text;
      }
    }
    decorateStats();
    enhancePages();
  }

  var scheduled = false;
  function scheduleSync() {
    if (scheduled) return;
    scheduled = true;
    var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    raf(function () { scheduled = false; syncShell(); });
  }
  syncShell();
  enhancePages();
  window.addEventListener("hashchange", scheduleSync);
  doc.addEventListener("click", function (ev) {
    var target = ev.target && ev.target.closest ? ev.target.closest("a[data-nav], .btn, button") : null;
    if (target) setTimeout(syncShell, 0);
  });
  if (window.MutationObserver) {
    new MutationObserver(scheduleSync).observe(originalMain, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden", "class"],
      characterData: true
    });
  }
})();
