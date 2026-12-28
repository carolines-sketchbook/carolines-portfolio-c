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

    const openImg = (src, alt) => {
        lbImg.src = src;
        lbImg.alt = alt;
        lbImg.style.display   = '';
        lbVideo.style.display = 'none';
        lbVideo.pause();
        overlay.classList.add('lightbox--open');
        document.body.style.overflow = 'hidden';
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
        closePage();
    };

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
            img.addEventListener('click', () => openImg(img.dataset.lightboxSrc || img.src, img.alt));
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

    overlay.addEventListener('click', close);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
});
