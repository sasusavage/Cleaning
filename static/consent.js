/* Cookie consent (replaces Termly).
 * Google Analytics is the only non-essential cookie on the site. Nothing from Google loads until the
 * visitor presses "Accept"; "Reject" is just as easy, and either choice can be changed later from any
 * element with [data-cookie-settings] (footer link, cookie policy page). The choice itself is stored in
 * one strictly necessary first-party cookie, dw_consent, for 6 months. */
(function () {
    'use strict';
    var script = document.currentScript;
    var gaId = script && script.getAttribute('data-ga-id');
    if (!gaId) return;

    var COOKIE = 'dw_consent';
    var MAX_AGE = 60 * 60 * 24 * 182;
    var banner = null;
    var gaLoaded = false;

    function readChoice() {
        var m = document.cookie.match(/(?:^|;\s*)dw_consent=(granted|denied)/);
        return m ? m[1] : null;
    }

    function saveChoice(value) {
        document.cookie = COOKIE + '=' + value + '; Max-Age=' + MAX_AGE + '; Path=/; SameSite=Lax' +
            (location.protocol === 'https:' ? '; Secure' : '');
    }

    function gtag() {
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push(arguments);
    }

    function loadAnalytics() {
        gtag('consent', 'update', { analytics_storage: 'granted' });
        if (gaLoaded) return;
        gaLoaded = true;
        var s = document.createElement('script');
        s.async = true;
        s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(gaId);
        document.head.appendChild(s);
    }

    function clearAnalyticsCookies() {
        gtag('consent', 'update', { analytics_storage: 'denied' });
        var host = location.hostname.replace(/^www\./, '');
        document.cookie.split(';').forEach(function (part) {
            var name = part.split('=')[0].trim();
            if (name === '_ga' || name.indexOf('_ga_') === 0 || name === '_gid') {
                ['', '; Domain=' + host, '; Domain=.' + host].forEach(function (domain) {
                    document.cookie = name + '=; Max-Age=0; Path=/' + domain;
                });
            }
        });
    }

    function hide() {
        if (banner) banner.hidden = true;
        document.body.classList.remove('cookie-banner-open');
    }

    function choose(value) {
        var previous = readChoice();
        saveChoice(value);
        if (value === 'granted') {
            loadAnalytics();
        } else if (previous === 'granted' || gaLoaded) {
            clearAnalyticsCookies();
        }
        hide();
    }

    function build() {
        banner = document.createElement('section');
        banner.className = 'cookie-banner';
        banner.setAttribute('aria-labelledby', 'cookie-banner-title');
        banner.innerHTML =
            '<div class="cookie-banner__inner">' +
                '<div class="cookie-banner__text">' +
                    '<h2 class="cookie-banner__title" id="cookie-banner-title">Cookies on this website</h2>' +
                    '<p>We use essential cookies to make the site work. With your permission, we also use ' +
                    'Google Analytics cookies to see how people use the site so we can improve it. ' +
                    '<a href="/cookie-policy">Read our cookie policy</a></p>' +
                '</div>' +
                '<div class="cookie-banner__actions">' +
                    '<button type="button" class="cookie-banner__button" data-consent="granted">Accept analytics cookies</button>' +
                    '<button type="button" class="cookie-banner__button" data-consent="denied">Reject analytics cookies</button>' +
                '</div>' +
            '</div>';
        banner.addEventListener('click', function (event) {
            var button = event.target.closest('[data-consent]');
            if (button) choose(button.getAttribute('data-consent'));
        });
        document.body.insertBefore(banner, document.body.firstChild);
    }

    function show(focus) {
        if (!banner) build();
        banner.hidden = false;
        document.body.classList.add('cookie-banner-open');
        if (focus) {
            var first = banner.querySelector('[data-consent]');
            if (first) first.focus();
        }
    }

    function init() {
        var choice = readChoice();
        if (choice === 'granted') loadAnalytics();
        else if (!choice) show(false);

        document.addEventListener('click', function (event) {
            var trigger = event.target.closest('[data-cookie-settings]');
            if (!trigger) return;
            event.preventDefault();
            show(true);
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
