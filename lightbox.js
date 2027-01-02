document.addEventListener('DOMContentLoaded', function () {
    const grid = document.querySelector('.grid-container-project');
    if (!grid) return;

    // Build overlay
    const overlay = document.createElement('div');
    overlay.id = 'lightbox';
    overlay.innerHTML = `
        <button id="lightbox-close" aria-label="Close">&times;</button>
        <img id="lightbox-img" alt="" style="display:none">
        <video id="lightbox-video" controls playsinline loop style="display:none"></video>
        <div id="lightbox-page" style="display:none">
            <div id="lightbox-page-view" tabindex="0" role="group" aria-label="Full webpage design. Scroll, drag or use the arrow keys to move it."><img alt="" draggable="false"></div>
            <span id="lightbox-page-bar" aria-hidden="true"></span>
        </div>
    `;
    document.body.appendChild(overlay);

    document.getElementById('lightbox-close').addEventListener('click', (e) => {
        e.stopPropagation();
        close();
    });

    const lbImg   = document.getElementById('lightbox-img');
    const lbVideo = document.getElementById('lightbox-video');

    const openImg = (src, alt, zoom) => {
        setZoomable(zoom, alt);
        lbImg.src = src;
        lbImg.alt = alt;
        lbImg.style.display   = '';
        lbVideo.style.display = 'none';
        lbVideo.pause();
        overlay.classList.add('lightbox--open');
        document.body.style.overflow = 'hidden';
        if (canZoom) lbImg.focus({ preventScroll: true });
    };

    const openVideo = (src) => {
        lbVideo.src           = src;
        lbVideo.style.display = '';
        lbImg.style.display   = 'none';
        lbVideo.muted = true;
        overlay.classList.add('lightbox--open');
        document.body.style.overflow = 'hidden';
        lbVideo.play().catch(() => {});
    };

    const close = () => {
        overlay.classList.remove('lightbox--open');
        document.body.style.overflow = '';
        lbVideo.pause();
        lbVideo.src = '';
        lbImg.src   = '';
        setZoomable();
        closePage();
    };

    // Zoomable image (data-zoom on the page image): click to zoom in on that spot, click again to
    // zoom out. While zoomed in, drag to look around; it trails the pointer and slides on a little.
    // data-zoom="0.62 0.56" is how much of the width and height can be reached, so empty margins stay out of view.
    const ZOOM = 2.8;
    const EASE_MS = 110;     // how softly it catches up with the pointer
    const SLIDE_MS = 260;    // how far it carries on after letting go
    const SLIDE_MAX = 2.5;   // top speed for that slide, in px per ms
    const DRAG_SLOP = 6;     // less movement than this is a click
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reach = [1, 1];
    let canZoom = false, zoomDrag = null, zoomDragged = false, zoomFrame = 0, zoomLast = 0;
    let view = { x: 0, y: 0, s: 1 };     // what is on screen now
    let goal = { x: 0, y: 0, s: 1 };     // where it is heading

    const drawZoom = () => {
        lbImg.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.s})`;
    };
    const stepZoom = time => {
        const k = calm.matches ? 1 : 1 - Math.exp(-Math.max(0, time - zoomLast) / EASE_MS);
        zoomLast = time;
        ['x', 'y', 's'].forEach(key => { view[key] += (goal[key] - view[key]) * k; });
        const settled = Math.abs(goal.x - view.x) < 0.1 && Math.abs(goal.y - view.y) < 0.1
            && Math.abs(goal.s - view.s) < 0.0005;
        if (settled) view = { ...goal };
        drawZoom();
        zoomFrame = settled ? 0 : requestAnimationFrame(stepZoom);
    };
    // Head for a new position, never past the edges of the artwork
    const zoomTo = (x, y, s) => {
        const roomX = Math.max(0, (lbImg.offsetWidth * reach[0] * s - overlay.clientWidth) / 2);
        const roomY = Math.max(0, (lbImg.offsetHeight * reach[1] * s - overlay.clientHeight) / 2);
        goal = { x: Math.max(-roomX, Math.min(roomX, x)), y: Math.max(-roomY, Math.min(roomY, y)), s };
        if (!zoomFrame) {
            zoomLast = performance.now();
            zoomFrame = requestAnimationFrame(stepZoom);
        }
    };
    const isZoomed = () => goal.s > 1;
    const labelZoom = alt => {
        if (alt !== undefined) lbImg.dataset.alt = alt;
        lbImg.setAttribute('aria-label', `${lbImg.dataset.alt}. ${isZoomed() ? 'Zoom out, or use the arrow keys to look around' : 'Zoom in'}`);
    };
    const toggleZoom = (clientX, clientY) => {
        if (isZoomed()) {
            zoomTo(0, 0, 1);
        } else {
            // Keep the clicked spot under the pointer
            const px = clientX - overlay.clientWidth / 2, py = clientY - overlay.clientHeight / 2;
            zoomTo(px - (px - view.x) / view.s * ZOOM, py - (py - view.y) / view.s * ZOOM, ZOOM);
        }
        lbImg.classList.toggle('is-zoomed', isZoomed());
        labelZoom();
    };
    const setZoomable = (zoom, alt) => {
        canZoom = typeof zoom === 'string';
        if (canZoom) reach = [0, 1].map(i => parseFloat(zoom.split(' ')[i]) || 1);
        cancelAnimationFrame(zoomFrame);
        zoomFrame = 0;
        zoomDrag = null;
        view = { x: 0, y: 0, s: 1 };
        goal = { ...view };
        lbImg.style.transform = '';
        lbImg.classList.remove('is-zoomed', 'is-grabbing');
        lbImg.classList.toggle('is-zoomable', canZoom);
        lbImg.draggable = !canZoom;
        if (canZoom) {
            lbImg.tabIndex = 0;
            lbImg.setAttribute('role', 'button');
            labelZoom(alt);
        } else {
            ['tabindex', 'role', 'aria-label'].forEach(name => lbImg.removeAttribute(name));
        }
    };

    overlay.addEventListener('pointerdown', () => {
        zoomDragged = false;
        overlay.classList.remove('lightbox--keys');
    }, true);
    overlay.addEventListener('keydown', () => overlay.classList.add('lightbox--keys'));   // focus ring for keyboard use only
    lbImg.addEventListener('pointerdown', e => {
        if (!canZoom || zoomDrag || !e.isPrimary || e.button !== 0) return;
        zoomDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: null, trail: [] };
        if (!isZoomed()) return;
        if (view.s === goal.s) zoomTo(view.x, view.y, goal.s);   // catch it if it is still sliding
        zoomDrag.from = { ...goal };
        lbImg.setPointerCapture(e.pointerId);
        lbImg.classList.add('is-grabbing');
    });
    lbImg.addEventListener('pointermove', e => {
        if (!zoomDrag || e.pointerId !== zoomDrag.id) return;
        const dx = e.clientX - zoomDrag.x, dy = e.clientY - zoomDrag.y;
        if (Math.hypot(dx, dy) >= DRAG_SLOP) zoomDragged = true;
        if (!zoomDrag.from || !zoomDragged) return;
        zoomTo(zoomDrag.from.x + dx, zoomDrag.from.y + dy, goal.s);
        const { trail } = zoomDrag;
        trail.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
        while (e.timeStamp - trail[0].t > 100) trail.shift();
    });
    const endZoomDrag = e => {
        if (!zoomDrag || e.pointerId !== zoomDrag.id) return;
        const { from, trail } = zoomDrag;
        zoomDrag = null;
        lbImg.classList.remove('is-grabbing');
        if (e.type !== 'pointerup') return;
        if (!zoomDragged) { toggleZoom(e.clientX, e.clientY); return; }
        const first = trail[0], end = trail[trail.length - 1];
        if (!from || calm.matches || trail.length < 2 || end.t <= first.t || e.timeStamp - end.t > 60) return;
        let vx = (end.x - first.x) / (end.t - first.t), vy = (end.y - first.y) / (end.t - first.t);
        const cap = Math.min(1, SLIDE_MAX / (Math.hypot(vx, vy) || 1));
        zoomTo(goal.x + vx * cap * SLIDE_MS, goal.y + vy * cap * SLIDE_MS, goal.s);
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => lbImg.addEventListener(type, endZoomDrag));
    lbImg.addEventListener('keydown', e => {
        if (!canZoom) return;
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (!e.repeat) toggleZoom(overlay.clientWidth / 2, overlay.clientHeight / 2);
            return;
        }
        const move = { ArrowLeft: [120, 0], ArrowRight: [-120, 0], ArrowUp: [0, 120], ArrowDown: [0, -120] }[e.key];
        if (!move || !isZoomed()) return;
        e.preventDefault();
        zoomTo(goal.x + move[0], goal.y + move[1], goal.s);
    });
    window.addEventListener('resize', () => { if (canZoom) zoomTo(goal.x, goal.y, goal.s); });

    const isDesktop = () => window.innerWidth > 680;

    // Tall page viewer: opens wide, then scroll or drag (with a short glide) to move through it
    const page     = document.getElementById('lightbox-page');
    const pageView = document.getElementById('lightbox-page-view');
    const pageImg  = pageView.querySelector('img');
    const pageBar  = document.getElementById('lightbox-page-bar');
    const GLIDE_MS = 220, GLIDE_MAX = 2;   // fade time, and top speed in px per ms
    let pageDrag = null, pageGlide, pageOpener = null;

    const updateBar = () => {
        const room = pageView.scrollHeight - pageView.clientHeight;
        const p = room > 0 ? pageView.scrollTop / room : 0;
        pageBar.style.transform = `translateY(${p * (pageView.clientHeight - 36 - pageBar.offsetHeight)}px)`;
    };
    const openPage = (src, alt, opener) => {
        pageImg.src = src;
        pageImg.alt = alt;
        lbImg.style.display   = 'none';
        lbVideo.style.display = 'none';
        page.style.display    = '';
        overlay.classList.add('lightbox--open');
        document.body.style.overflow = 'hidden';
        pageOpener = opener;
        pageView.scrollTop = 0;
        updateBar();
        pageView.focus({ preventScroll: true });
    };
    const closePage = () => {
        cancelAnimationFrame(pageGlide);
        pageDrag = null;
        pageView.classList.remove('is-grabbing');
        page.style.display = 'none';
        if (pageOpener) {
            pageOpener.focus({ preventScroll: true });
            pageOpener.dispatchEvent(new CustomEvent('website-close'));
        }
        pageOpener = null;
    };
    const glidePage = speed => {
        let v = Math.max(-GLIDE_MAX, Math.min(GLIDE_MAX, speed));
        let top = pageView.scrollTop;
        let last = performance.now();
        const step = time => {
            const dt = Math.max(0, time - last);
            last = time;
            const fade = Math.exp(-dt / GLIDE_MS);
            top += v * GLIDE_MS * (1 - fade);
            v *= fade;
            pageView.scrollTop = top;
            const room = pageView.scrollHeight - pageView.clientHeight;
            if (Math.abs(v) > 0.01 && top > 0 && top < room) pageGlide = requestAnimationFrame(step);
        };
        pageGlide = requestAnimationFrame(step);
    };

    pageView.addEventListener('scroll', updateBar);
    window.addEventListener('resize', updateBar);
    pageView.addEventListener('wheel', () => cancelAnimationFrame(pageGlide), { passive: true });
    pageView.addEventListener('keydown', () => cancelAnimationFrame(pageGlide));
    // Touch screens already drag and glide natively, so this is for mouse and pen
    pageView.addEventListener('pointerdown', e => {
        cancelAnimationFrame(pageGlide);
        if (e.pointerType === 'touch' || e.button !== 0) return;
        pageDrag = { id: e.pointerId, y: e.clientY, top: pageView.scrollTop, trail: [] };
        pageView.setPointerCapture(e.pointerId);
        pageView.classList.add('is-grabbing');
    });
    pageView.addEventListener('pointermove', e => {
        if (!pageDrag || e.pointerId !== pageDrag.id) return;
        pageView.scrollTop = pageDrag.top - (e.clientY - pageDrag.y);
        pageDrag.trail.push({ y: e.clientY, t: e.timeStamp });
        while (e.timeStamp - pageDrag.trail[0].t > 100) pageDrag.trail.shift();
    });
    const endPageDrag = e => {
        if (!pageDrag || e.pointerId !== pageDrag.id) return;
        const { trail } = pageDrag;
        pageDrag = null;
        pageView.classList.remove('is-grabbing');
        const first = trail[0], end = trail[trail.length - 1];
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (e.type === 'pointerup' && !reduced && trail.length > 1 && end.t > first.t && e.timeStamp - end.t < 60) {
            glidePage((first.y - end.y) / (end.t - first.t));
        }
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => pageView.addEventListener(type, endPageDrag));
    pageView.addEventListener('dragstart', e => e.preventDefault());
    page.addEventListener('click', e => e.stopPropagation());

    // Images — desktop only
    grid.querySelectorAll('img.parallax-img').forEach(img => {
        // Draggable box: website-scroll.js decides what counts as a click
        const dragBox = img.closest('.stl-website');
        if (dragBox) {
            dragBox.addEventListener('website-open', e => {
                if (!isDesktop()) return;
                e.preventDefault();   // tells website-scroll.js it opened, so it stays paused
                openPage(img.src, img.alt, dragBox);
            });
            return;
        }
        if (isDesktop()) {
            img.style.cursor = 'pointer';
            img.addEventListener('click', () => openImg(img.dataset.lightboxSrc || img.src, img.alt, img.dataset.zoom));
        }
    });

    // Videos — lightbox on desktop, native fullscreen on mobile
    grid.querySelectorAll('video.parallax-img').forEach(video => {
        video.style.cursor = 'pointer';

        const resumeLoop = () => {
            video.setAttribute('playsinline', '');
            video.removeAttribute('controls');
            video.muted = true;
            video.play().catch(() => {});
        };

        video.addEventListener('webkitendfullscreen', resumeLoop);
        document.addEventListener('fullscreenchange', () => {
            if (!document.fullscreenElement) resumeLoop();
        });

        const handler = () => {
            if (isDesktop()) {
                const src = video.querySelector('source')?.src || video.src;
                openVideo(src);
            } else if (video.webkitEnterFullscreen) {
                // iOS Safari native fullscreen
                video.removeAttribute('playsinline');
                video.webkitEnterFullscreen();
            } else if (video.requestFullscreen) {
                // Android — add controls so user can pause/exit
                video.setAttribute('controls', '');
                video.requestFullscreen();
            }
        };

        video.addEventListener('click', handler);
        video.addEventListener('touchend', (e) => { e.preventDefault(); handler(); });
    });

    // Clicking media itself shouldn't close — only the dark background
    lbImg.addEventListener('click', e => e.stopPropagation());
    lbVideo.addEventListener('click', e => e.stopPropagation());

    overlay.addEventListener('click', () => { if (!zoomDragged) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
});
