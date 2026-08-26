// patch-2.js — compatibility patch for Telia Play Unlocked
//
// Fetched at boot by js/patch-loader.js and run in global scope, after the
// app's built-in polyfills and before any Telia portal code. Lets an engine
// gap be fixed with a git push instead of rebuilding and sideloading an IPK
// onto every TV.
//
// Rules for anything added here:
//   * must be idempotent — it may run twice (cached replay after a failed fetch)
//   * must feature-detect — never clobber a working native implementation
//   * must not throw — a throwing patch is quarantined after 2 attempts, and
//     until then it costs every TV a failed boot
//   * keep it to polyfills and small shims; real changes belong in a release
//
// Bump patchVersion in manifest.json whenever this file changes, or nothing
// will re-download it.
//
// v2 adds Element/Document.getAnimations. Found by the app's own compat
// reporting: 8 hits on route #/channels from an OLED55G13LA on Chrome 79.

(function () {
    'use strict';
    var added = [];

    function defineArrayMethod(name, fn) {
        if (Array.prototype[name]) return;
        Object.defineProperty(Array.prototype, name, {
            value: fn, writable: true, configurable: true, enumerable: false
        });
        added.push('Array.prototype.' + name);
    }

    // ES2023 change-array-by-copy (Chrome 110). toReversed is the one that broke
    // video on every LG TV: the portal authorises playback, fetches the stream
    // data, then throws before handing a manifest to the player.
    defineArrayMethod('toReversed', function () {
        return Array.prototype.slice.call(this).reverse();
    });
    defineArrayMethod('toSorted', function (cmp) {
        return Array.prototype.slice.call(this).sort(cmp);
    });
    defineArrayMethod('toSpliced', function () {
        var copy = Array.prototype.slice.call(this);
        Array.prototype.splice.apply(copy, arguments);
        return copy;
    });
    defineArrayMethod('with', function (index, value) {
        var copy = Array.prototype.slice.call(this);
        index = Math.trunc(index) || 0;
        if (index < 0) index += copy.length;
        if (index < 0 || index >= copy.length) throw new RangeError('Invalid index : ' + index);
        copy[index] = value;
        return copy;
    });

    // ES2022 (Chrome 97)
    defineArrayMethod('findLast', function (pred, thisArg) {
        for (var i = this.length - 1; i >= 0; i--) {
            if (pred.call(thisArg, this[i], i, this)) return this[i];
        }
        return undefined;
    });
    defineArrayMethod('findLastIndex', function (pred, thisArg) {
        for (var i = this.length - 1; i >= 0; i--) {
            if (pred.call(thisArg, this[i], i, this)) return i;
        }
        return -1;
    });

    // ----------------------------------------------------------------
    // Element.getAnimations / Document.getAnimations  (Chrome 84)
    // ----------------------------------------------------------------
    // webOS 6 is Chrome 79, so these are missing while Element.animate() and
    // the Animation constructor are both present. Rather than returning an
    // empty array, wrap animate() and keep a registry, so callers that poll
    // for running animations get real answers for anything the page started
    // through the Web Animations API.
    //
    // Caveat worth knowing: animations declared in CSS (transitions and
    // @keyframes) are not visible to this - only ones created via .animate().
    // A caller waiting on a CSS transition sees [] and proceeds immediately,
    // which is the same behaviour as the no-op fallback and is fine on a TV.
    if (typeof Element !== 'undefined' && Element.prototype && !Element.prototype.getAnimations) {
        var LIVE = [];

        if (typeof Element.prototype.animate === 'function') {
            var nativeAnimate = Element.prototype.animate;
            Element.prototype.animate = function () {
                var anim = nativeAnimate.apply(this, arguments);
                try {
                    LIVE.push({ el: this, anim: anim });
                    // Drop it once it can no longer be "running".
                    var drop = function () {
                        for (var i = LIVE.length - 1; i >= 0; i--) {
                            if (LIVE[i].anim === anim) LIVE.splice(i, 1);
                        }
                    };
                    if (anim && typeof anim.addEventListener === 'function') {
                        anim.addEventListener('finish', drop);
                        anim.addEventListener('cancel', drop);
                    } else if (anim && anim.finished && anim.finished.then) {
                        anim.finished.then(drop, drop);
                    }
                } catch (e) {}
                return anim;
            };
            added.push('Element.prototype.animate (registry wrapper)');
        }

        function running(entry) {
            try {
                var s = entry.anim && entry.anim.playState;
                return s !== 'finished' && s !== 'idle';
            } catch (e) { return false; }
        }

        Object.defineProperty(Element.prototype, 'getAnimations', {
            value: function () {
                var self = this, out = [];
                for (var i = 0; i < LIVE.length; i++) {
                    if (LIVE[i].el === self && running(LIVE[i])) out.push(LIVE[i].anim);
                }
                return out;
            },
            writable: true, configurable: true, enumerable: false
        });
        added.push('Element.prototype.getAnimations');

        if (typeof Document !== 'undefined' && Document.prototype && !Document.prototype.getAnimations) {
            Object.defineProperty(Document.prototype, 'getAnimations', {
                value: function () {
                    var out = [];
                    for (var i = 0; i < LIVE.length; i++) if (running(LIVE[i])) out.push(LIVE[i].anim);
                    return out;
                },
                writable: true, configurable: true, enumerable: false
            });
            added.push('Document.prototype.getAnimations');
        }
    }

    if (added.length) {
        console.log('[PATCH] patch-2 added: ' + added.join(', '));
    } else {
        console.log('[PATCH] patch-2: engine already has everything, nothing added');
    }
})();
