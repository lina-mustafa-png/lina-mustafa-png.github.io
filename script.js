
(() => {

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    );

    const hero = document.querySelector(".hero");

    const title = document.getElementById("hero-title");

    const progress = document.querySelector(".scroll-progress");


    /* =========================
       RESPONSIVE NAME SIZING
    ========================= */

    function fitName() {

        if (!title) return;

        title.style.fontSize = "";

        const words = [
            ...title.querySelectorAll(".name-word")
        ];

        if (!words.length) return;

        const stacked =
            getComputedStyle(title).flexDirection === "column";

        const style = getComputedStyle(title);

        const gap = parseFloat(style.columnGap) || 0;

        const available = title.clientWidth - 4;

        const width = stacked

            ? Math.max(
                ...words.map(
                    word => word.getBoundingClientRect().width
                )
            )

            : words.reduce(
                (sum, word) =>
                    sum + word.getBoundingClientRect().width,
                0
            ) + gap;

        if (width > available) {

            title.style.fontSize =
                (parseFloat(style.fontSize) * available / width) + "px";

        }
    }


    /* =========================
       INTERACTIVE HERO GLOW
    ========================= */

    if (hero) {

        hero.addEventListener("pointermove", event => {

            if (
                reducedMotion.matches ||
                event.pointerType === "touch"
            ) return;

            const rect = hero.getBoundingClientRect();

            hero.style.setProperty(
                "--mx",
                event.clientX - rect.left + "px"
            );

            hero.style.setProperty(
                "--my",
                event.clientY - rect.top + "px"
            );

        });

        hero.addEventListener("pointerleave", () => {

            hero.style.removeProperty("--mx");

            hero.style.removeProperty("--my");

        });

    }


    /* =========================
       STICKY PROJECT GALLERY
    ========================= */

    const layout = document.querySelector(".work-layout");

    const stage = document.querySelector(".work-stage");

    const cards = [
        ...document.querySelectorAll(".work-layout .project-card")
    ];

    const images = [];


    if (layout && stage && cards.length) {

        cards.forEach(card => {

            const original = card.querySelector(
                ".project-preview img"
            );

            if (!original) return;

            const image = original.cloneNode();

            image.className = "stage-image";

            image.alt = "";

            image.removeAttribute("loading");

            stage.appendChild(image);

            images.push(image);

        });

        if (images.length === cards.length) {

            layout.classList.add("gallery-ready");

        }

    }


    let active = -1;


function activateProject(index) {
    if (index === active) return;

    active = index;

    cards.forEach((card, i) => {
        card.classList.toggle("is-active", i === index);
    });

    images.forEach((image, i) => {
        image.classList.toggle("is-active", i === index);
    });

    // Update the screenshot link to the active project's demo.
    const demoLink = cards[index].querySelector(".project-preview");

    if (stage && demoLink) {
        stage.href = demoLink.href;
        stage.target = demoLink.target;
        stage.rel = demoLink.rel;

        stage.setAttribute(
            "aria-label",
            demoLink.getAttribute("aria-label") || "Open project"
        );
    }
}


    /* =========================
       SCROLL PROGRESS
       AND PROJECT TRANSITIONS
    ========================= */

    function updateScroll() {

        if (progress) {

            const max =
                document.documentElement.scrollHeight -
                window.innerHeight;

            const amount = max > 0

                ? Math.min(
                    1,
                    Math.max(0, window.scrollY / max)
                )

                : 0;

            progress.style.transform =
                "scaleX(" + amount + ")";

        }


        if (!cards.length) return;

        const target = window.innerHeight * 0.5;

        let closest = 0;

        let distance = Infinity;


        cards.forEach((card, i) => {

            const rect = card.getBoundingClientRect();

            const current = Math.abs(
                rect.top + rect.height / 2 - target
            );

            if (current < distance) {

                closest = i;

                distance = current;

            }

        });

        activateProject(closest);

    }


    let frame = 0;


    function scheduleUpdate() {

        if (frame) return;

        frame = requestAnimationFrame(() => {

            frame = 0;

            updateScroll();

        });

    }


    window.addEventListener(
        "scroll",
        scheduleUpdate,
        { passive: true }
    );


    window.addEventListener("resize", () => {

        fitName();

        scheduleUpdate();

    });


    window.addEventListener("load", () => {

        fitName();

        updateScroll();

    });


    if (document.fonts) {

        document.fonts.ready.then(fitName);

    }


    fitName();

    updateScroll();


    /* =========================
       SCROLL REVEAL ANIMATIONS
    ========================= */

    if (
        "IntersectionObserver" in window &&
        !reducedMotion.matches
    ) {

        const observer = new IntersectionObserver(

            entries => {

                entries.forEach(entry => {

                    if (!entry.isIntersecting) return;

                    entry.target.classList.add("is-visible");

                    observer.unobserve(entry.target);

                });

            },

            {
                threshold: 0.10
            }

        );


        document.querySelectorAll(

            ".section-heading, .skill-card, .about-copy, .portrait, .contact-block, .about-portrait, .about-intro, .recognition-item, .experience-entry"

        ).forEach(element => {

            if (
                element.getBoundingClientRect().top >=
                window.innerHeight
            ) {

                element.classList.add("reveal-item");

                observer.observe(element);

            }

        });

    }


    /* =========================
       COPY EMAIL
    ========================= */

    const copyButton = document.getElementById("copy-email");

    const copyStatus = document.getElementById("copy-status");


    if (copyButton && copyStatus) {

        copyButton.addEventListener("click", async () => {

            const email = copyButton.dataset.email;


            try {

                if (
                    navigator.clipboard &&
                    window.isSecureContext
                ) {

                    await navigator.clipboard.writeText(email);

                } else {

                    const input = document.createElement("textarea");

                    input.value = email;

                    input.style.position = "fixed";

                    input.style.opacity = "0";

                    document.body.appendChild(input);

                    input.select();

                    let copied;

                    try {

                        copied = document.execCommand("copy");

                    } finally {

                        input.remove();

                    }

                    if (!copied) {

                        throw new Error("Copy unavailable");

                    }

                }

                copyStatus.textContent = "Email copied!";

            } catch {

                copyStatus.textContent =
                    "Unable to copy automatically. You can select the email address to copy it.";

            }

        });

    }

})();

// =========================================
// ANIMATED MATHEMATICAL RIBBON
// =========================================

(() => {

  const canvas = document.getElementById("hero-ribbon");

  if (!canvas) return;

  const ctx = canvas.getContext("2d");

  if (!ctx) return;

  const motion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  let width = 0;
  let height = 0;
  let dpr = 1;

  let visible = true;
  let frame = 0;
  let elapsed = 0;
  let last = null;

  const clamp = (x, min, max) =>
    Math.min(max, Math.max(min, x));

  const tau = Math.PI * 2;


  // MATHEMATICAL RIBBON SURFACE

  function point(u, v, time) {

    const angle =
      tau * (1.12 * u + .10) - time * .21;

    const wave =
      tau * (.82 * u - .16) + time * .30;

    const halfWidth = Math.min(
      height * .35,
      width * .13
    );

    return {

      x:
        width * (-.04 + 1.08 * u) +
        v * halfWidth * .21 * Math.sin(angle),

      y:
        height * (
          .61 -
          .20 * u +
          .22 * Math.sin(wave)
        ) +
        v * halfWidth * Math.cos(angle)

    };

  }


  // SATIN-LIKE LIGHTING

  function shade(u, v, time) {

    const angle =
      tau * (1.12 * u + .10) - time * .21;

    const highlight = Math.exp(

      -Math.pow(
        (v - .48 * Math.sin(angle + .6)) * 2.3,
        2
      )

    );

    const light = clamp(

      .22 +
      .56 * highlight +
      .20 * Math.abs(Math.cos(angle + .7)),

      0,
      1

    );

    // Dusty rose and blush pink

    const dark = [172, 58, 102];

    const pale = [255, 223, 231];

    return "rgb(" +

      dark.map((channel, i) =>

        Math.round(
          channel + (pale[i] - channel) * light
        )

      ).join(",") +

      ")";

  }


  // DRAW THE RIBBON

  function draw(time) {

    if (!width || !height) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, width, height);

    const lengthSteps = 120;

    const widthSteps = 24;

    for (let j = 0; j < widthSteps; j++) {

      const v0 =
        -1 + 2 * j / widthSteps;

      const v1 =
        -1 + 2 * (j + 1) / widthSteps;

      const middle =
        (v0 + v1) / 2;

      ctx.beginPath();


      // First edge of the ribbon strip

      for (let i = 0; i <= lengthSteps; i++) {

        const p = point(
          i / lengthSteps,
          v0,
          time
        );

        if (i === 0) {

          ctx.moveTo(p.x, p.y);

        } else {

          ctx.lineTo(p.x, p.y);

        }

      }


      // Opposite edge of the ribbon strip

      for (let i = lengthSteps; i >= 0; i--) {

        const p = point(
          i / lengthSteps,
          v1,
          time
        );

        ctx.lineTo(p.x, p.y);

      }

      ctx.closePath();


      // Gradient shading

      const gradient =
        ctx.createLinearGradient(
          0,
          0,
          width,
          0
        );

      for (let i = 0; i <= 24; i++) {

        const u = i / 24;

        gradient.addColorStop(
          u,
          shade(u, middle, time)
        );

      }

      ctx.fillStyle = gradient;

      ctx.fill();

      ctx.strokeStyle = gradient;

      ctx.lineWidth = .65;

      ctx.stroke();

    }

  }


  // RESIZE FOR DIFFERENT SCREEN SIZES

  function resize() {

    const bounds =
      canvas.getBoundingClientRect();

    width = bounds.width;

    height = bounds.height;

    dpr = Math.min(
      window.devicePixelRatio || 1,
      2
    );

    canvas.width = Math.max(
      1,
      Math.round(width * dpr)
    );

    canvas.height = Math.max(
      1,
      Math.round(height * dpr)
    );

    draw(elapsed);

  }


  // ANIMATION LOOP

  function tick(now) {

    frame = 0;

    if (
      !visible ||
      motion.matches ||
      document.hidden
    ) {

      last = null;

      return;

    }

    if (last !== null) {

      elapsed +=
        Math.min(now - last, 48) / 1000;

    }

    last = now;

    draw(elapsed);

    frame = requestAnimationFrame(tick);

  }


  // PAUSE WHEN THE HERO IS NOT VISIBLE

  function sync() {

    if (frame) {

      cancelAnimationFrame(frame);

    }

    frame = 0;

    last = null;

    draw(elapsed);

    if (
      visible &&
      !motion.matches &&
      !document.hidden
    ) {

      frame = requestAnimationFrame(tick);

    }

  }


  // INITIALIZE

  resize();

  if ("ResizeObserver" in window) {

    new ResizeObserver(resize).observe(canvas);

  } else {

    window.addEventListener(
      "resize",
      resize,
      { passive: true }
    );

  }

  if ("IntersectionObserver" in window) {

    new IntersectionObserver(entries => {

      visible = entries[0].isIntersecting;

      sync();

    }).observe(canvas);

  }

  motion.addEventListener("change", sync);

  document.addEventListener(
    "visibilitychange",
    sync
  );

  sync();

})();