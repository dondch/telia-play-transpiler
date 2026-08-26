// patch-1.js — compatibility patch for Telia Play Unlocked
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

    if (added.length) {
        console.log('[PATCH] patch-1 added: ' + added.join(', '));
    } else {
        console.log('[PATCH] patch-1: engine already has everything, nothing added');
    }
})();
