import qrcode from 'qrcode-generator';
import gsap from 'gsap';
import { MOTION } from '@/config/motion.js';
import { Rotary } from '@/core/Rotary.js';
import { fotoDe, precargar } from '@/config/fotos.js';
import { dibujar, icono } from '@/ui/iconos.js';

/** Tramo del alto donde vive el riel, en fracciones. Igual que en Aportes judios. */
const RAIL_TOP = 0.16;
const RAIL_BOTTOM = 0.84;

/**
 * Linea de tiempo. Se usa en el eje 3 —nueve mitos— y en el eje 4 —cinco
 * tramos de politicas de Estado—. La pieza no sabe de que habla: recibe
 * paradas con tres bloques y las recorre.
 *
 * Dos gestos que no se pisan:
 * - Deslizar el marcador a lo alto recorre el tiempo.
 * - Girarlo abre los bloques del mito seleccionado.
 *
 * El riel va vertical aunque el eje sea temporal. Dos razones: en X la
 * posicion ya decide de que lado se acomoda el contenido, asi que recorrer a
 * lo ancho reacomodaria la pantalla en el camino; y un riel abajo le come al
 * texto la unica zona donde entra, que fue exactamente lo que paso cuando se
 * probo acostado.
 *
 * De cada mito, el equipo de contenido escribio tres bloques —origen, como se
 * construyo el prejuicio e idea clave— y aparecen de a uno. Los tres juntos
 * son un parrafo largo, y un parrafo largo en una mesa no se lee.
 */
/** QR en SVG, con los módulos en currentColor. */
function qrSvg(url) {
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  }
  return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
}

export class Mitos {
  #data;
  #onExit;
  #rotary = new Rotary();
  #visorAbierto = false;
  #punto = -1;
  #index = -1;
  /** Bloques abiertos en cada mito. Se recuerda al volver. */
  #abiertos = [];

  /**
   * @param {any} data
   * @param {() => void} onExit
   */
  constructor(data, onExit) {
    this.#data = data;
    this.#onExit = onExit;
    this.#abiertos = data.mitos.map(() => 1);
    precargar(data.mitos.map((m) => m.imagen?.src));
    this.el = this.#build();
    this.#select(0, true);
  }

  destroy() {
    gsap.killTweensOf(this.el.querySelectorAll('*'));
    this.el.remove();
  }

  /** Deslizar: la altura del marcador elige el mito. */
  applyPosition(_x, y, _w, h) {
    // Con la imagen ampliada, mover el marcador no cambia de mito.
    if (this.#visorAbierto) return;
    const top = h * RAIL_TOP;
    const span = h * (RAIL_BOTTOM - RAIL_TOP);
    const n = this.#data.mitos.length;
    const t = Math.min(1, Math.max(0, (y - top) / span));
    this.#select(Math.round(t * (n - 1)));
  }

  /** Girar: abre el bloque siguiente del mito actual, o cierra el ultimo. */
  applyRotation(rotation) {
    this.#rotary.feed(rotation, 45, (direction) => {
      if (this.#visorAbierto) {
        const n = this.#mito?.imagen?.puntos?.length ?? 0;
        if (n) this.#elegirPunto((this.#punto + direction + n) % n);
        return;
      }
      if (direction > 0) this.#revelar();
      else this.#ocultar();
    });
  }

  get #mito() {
    return this.#data.mitos[this.#index];
  }

  /**
   * Bloques que esa parada trae escritos. No todas tienen los tres: en el eje
   * 4 hay tramos con una sola linea, y forzar tres dejaba rotulos con nada
   * debajo.
   * @param {number} [index]
   */
  #bloquesDe(index = this.#index) {
    const m = this.#data.mitos[index];
    return this.#data.bloques.filter((b) => m?.[b.k]);
  }

  #build() {
    const t = this.#data.ui;
    const n = this.#data.mitos.length;
    const root = document.createElement('div');
    root.className = 'mit';
    // Piezas de texto corto (la escalada) usan una escala más grande: con la
    // escala de siempre dejaban media pantalla vacía.
    if (this.#data.escala) root.dataset.escala = this.#data.escala;
    // Foto en banda: ocupa todo el ancho de la ficha, entre el título y los
    // bloques, con la imagen entera centrada y un fondo desenfocado de sí misma.
    if (this.#data.fotoLayout) root.dataset.fotoLayout = this.#data.fotoLayout;
    root.innerHTML = `
      <div class="mit__rail">
        <div class="mit__line"></div>
        <ol class="mit__ticks">
          ${this.#data.mitos
            .map(
              (m, i) =>
                `<li data-index="${i}" data-cat="${m.cat}"><span>${
                  m.icono ? icono(m.icono, 'mit__tickicono') : ''
                }${m.eje ?? m.y}</span></li>`,
            )
            .join('')}
        </ol>
      </div>

      <div class="mit__nav">
        <p class="mit__hint">${t.hint}</p>
      </div>

      <ul class="mit__leyenda">
        ${Object.entries(this.#data.categorias)
          .map(([k, label]) => {
            const ic = this.#data.categoriaIconos?.[k];
            return `<li data-cat="${k}" style="--c: var(--${k})">${ic ? icono(ic, 'mit__caticono') : '<i></i>'}${label}</li>`;
          })
          .join('')}
      </ul>

      <article class="mit__card">
        <figure class="mit__figura" hidden>
          <div class="mit__foto"><div class="mit__fondo"></div><img alt="" /><span class="mit__pendiente">${t.imagePending ?? ''}</span><div class="mit__cita" hidden></div>
            <button class="mit__ampliar" type="button" data-act="ampliar" hidden>${icono('maximize-2')}<span>${t.expand ?? ''}</span></button></div>
          <figcaption data-slot="epigrafe"></figcaption>
        </figure>
        <p class="mit__meta">
          <span data-slot="era"></span>
          <span class="mit__cat" data-slot="cat"></span>
        </p>
        <div class="mit__titulo">
          <span class="mit__icono" hidden></span>
          <h1 class="mit__frase" data-slot="frase"></h1>
        </div>
        <div class="mit__bloques" data-slot="bloques"></div>
        <p class="mit__vacio" data-slot="vacio">${t.pending}</p>
        <div class="mit__acciones">
          <button class="mit__btn" data-act="revelar"></button>
          <ol class="mit__pasos">${this.#data.bloques.map(() => '<li></li>').join('')}</ol>
          <span class="mit__listo" hidden>${icono('check')}</span>
        </div>
      </article>

      <section class="mit__visor" hidden>
        <div class="mit__visorimg">
          <div class="mit__lienzo"><img alt="" /><div class="mit__puntos"></div></div>
        </div>
        <aside class="mit__visorpanel">
          <p class="mit__visorepi" data-slot="visorEpigrafe"></p>
          <p class="mit__visorhint" data-slot="visorHint"></p>
          <div class="mit__punto">
            <p class="mit__puntonum" data-slot="puntoNum"></p>
            <h2 class="mit__puntotit" data-slot="puntoTit"></h2>
            <p class="mit__puntotxt" data-slot="puntoTxt"></p>
          </div>
          <button class="mit__btn mit__cerrar" type="button" data-act="cerrar">${icono('x')}<span>${t.close ?? ''}</span></button>
        </aside>
      </section>`;

    root.addEventListener('pointerdown', (event) => {
      // Solo el boton principal. El secundario tiene que llegar al navegador.
      if (event.button !== 0) return;
      const target = event.target;
      if (!(target instanceof Element)) return;

      const tick = target.closest('.mit__ticks li');
      if (tick?.dataset.index) {
        event.stopPropagation();
        this.#select(Number.parseInt(tick.dataset.index, 10));
        return;
      }
      if (target.closest('[data-act="ampliar"]')) {
        event.stopPropagation();
        this.#abrirVisor();
        return;
      }
      if (target.closest('[data-act="cerrar"]')) {
        event.stopPropagation();
        this.#cerrarVisor();
        return;
      }
      const punto = target.closest('.mit__pt');
      if (punto?.dataset.index) {
        event.stopPropagation();
        this.#elegirPunto(Number.parseInt(punto.dataset.index, 10));
        return;
      }
      if (this.#visorAbierto) {
        event.stopPropagation();
        return;
      }
      if (target.closest('[data-act="revelar"]')) {
        event.stopPropagation();
        this.#revelar();
      }
    });

    // Las paradas se reparten en el mismo tramo que lee applyPosition: el punto
    // de cada mito queda donde hay que apoyar el marcador.
    [...root.querySelectorAll('.mit__ticks li')].forEach((li, i) => {
      li.style.top = `${(RAIL_TOP + (i / (n - 1)) * (RAIL_BOTTOM - RAIL_TOP)) * 100}%`;
    });

    if (this.#data.fotoLayout === 'banda') {
      root.querySelector('.mit__titulo').after(root.querySelector('.mit__figura'));
    }
    // Foto al lado: debajo del título, la imagen a la izquierda con alto fijo
    // (el ancho sale de su proporción) y el texto a su derecha.
    if (this.#data.fotoLayout === 'lado') {
      const cuerpo = document.createElement('div');
      cuerpo.className = 'mit__cuerpo';
      const texto = document.createElement('div');
      texto.className = 'mit__texto';
      root.querySelector('.mit__titulo').after(cuerpo);
      cuerpo.append(root.querySelector('.mit__figura'), texto);
      texto.append(
        root.querySelector('.mit__bloques'),
        root.querySelector('.mit__vacio'),
        root.querySelector('.mit__acciones'),
      );
    }
    return root;
  }

  /** @param {string} slot @param {string} value */
  #set(slot, value) {
    const el = this.el.querySelector(`[data-slot="${slot}"]`);
    if (!el) return;
    el.textContent = value ?? '';
    el.hidden = !value;
  }

  /** @param {number} index @param {boolean} [immediate] */
  #select(index, immediate = false) {
    if (index === this.#index) return;
    const baja = index > this.#index;
    if (this.#visorAbierto) this.#cerrarVisor(true);
    this.#index = index;
    // Apenas el visitante recorre, la instrucción ya cumplió y se apaga.
    if (!immediate) this.el.dataset.guiado = 'true';
    const m = this.#mito;

    this.#set('era', m.era);
    this.#set('frase', m.frase);
    this.#pintarIcono(m, immediate);
    this.#pintarFoto(m, baja, immediate);

    const cat = this.el.querySelector('[data-slot="cat"]');
    const catIcono = this.#data.categoriaIconos?.[m.cat];
    cat.innerHTML = catIcono ? icono(catIcono, 'mit__caticono') : '';
    cat.append(this.#data.categorias[m.cat] ?? '');
    cat.dataset.cat = m.cat;

    for (const tick of this.el.querySelectorAll('.mit__ticks li')) {
      const i = Number(tick.dataset.index);
      tick.dataset.on = String(i === index);
      tick.dataset.leido = String(
        this.#abiertos[i] >= this.#bloquesDe(i).length && !this.#data.mitos[i].vacio,
      );
    }

    const caja = this.el.querySelector('[data-slot="bloques"]');
    const vacio = this.el.querySelector('[data-slot="vacio"]');
    const acciones = this.el.querySelector('.mit__acciones');
    caja.replaceChildren();

    // El mito 9 llego sin texto. Se dice, en vez de dejar un hueco que parezca
    // un error de la pieza.
    if (m.vacio) {
      vacio.hidden = false;
      acciones.hidden = true;
    } else {
      vacio.hidden = true;
      acciones.hidden = false;
      for (const b of this.#bloquesDe()) {
        const bloque = document.createElement('div');
        bloque.className = 'mit__bloque';
        bloque.dataset.k = b.k;
        bloque.innerHTML = '<p class="mit__rot"></p><p class="mit__txt"></p>';
        const rot = bloque.querySelector('.mit__rot');
        rot.innerHTML = b.icono ? icono(b.icono, 'mit__roticono') : '';
        rot.append(b.rot);
        bloque.querySelector('.mit__txt').textContent = m[b.k];
        caja.append(bloque);
      }
      this.#pintarBloques(true);
    }

    if (!immediate) {
      gsap.fromTo(
        this.el.querySelector('.mit__card'),
        { opacity: 0.35, y: 10 },
        { opacity: 1, y: 0, duration: MOTION.dur.paso, ease: MOTION.ease.sale, overwrite: true },
      );
    }
  }

  /**
   * El ícono de la parada, si lo tiene. Se dibuja trazo por trazo al llegar.
   * @param {any} m @param {boolean} immediate
   */
  #pintarIcono(m, immediate) {
    const caja = this.el.querySelector('.mit__icono');
    caja.hidden = !m.icono;
    caja.dataset.cat = m.cat;
    caja.innerHTML = m.icono ? icono(m.icono) : '';
    if (!m.icono || immediate) return;
    dibujar(caja);
  }

  /**
   * La foto del caso, si la tiene. Se descubre en el sentido del recorrido:
   * bajando por el riel entra de arriba hacia abajo, subiendo al revés.
   * @param {any} m @param {boolean} baja @param {boolean} immediate
   */
  #pintarFoto(m, baja, immediate) {
    const t = this.#data.ui;
    const card = this.el.querySelector('.mit__card');
    const figura = this.el.querySelector('.mit__figura');
    const img = figura.querySelector('img');
    const src = m.imagen?.src;
    // Cita en lugar de imagen: el texto de una publicación o un titular, armado
    // con la tipografía de la mesa en vez de mostrar la captura de pantalla.
    const cita = figura.querySelector('.mit__cita');
    const citas = m.imagen?.cita;
    cita.hidden = !citas;
    figura.dataset.cita = String(Boolean(citas));
    if (citas) {
      card.dataset.foto = 'true';
      figura.hidden = false;
      figura.dataset.pendiente = 'false';
      img.hidden = true;
      // En las fichas de cita no hay «Ampliar»: la foto sola, sin la cita, no explica nada.
      figura.querySelector('.mit__ampliar').hidden = true;
      figura.querySelector('.mit__fondo').style.backgroundImage = 'none';
      cita.dataset.n = String(citas.length);
      cita.dataset.foto = String(Boolean(src));
      // Con foto: la imagen arriba, como en una ficha.
      const fotoCita = src ? `<div class="mit__citafoto" style="background-image:url('${fotoDe(src)}')"></div>` : '';
      if (src) img.src = fotoDe(src);
      cita.style.setProperty('--c', `var(--${m.cat})`);
      cita.innerHTML = fotoCita + citas
        .map(
          (c) =>
            `<div class="mit__citaitem"><p class="mit__citatxt">${c.texto}</p><div class="mit__citapie"><p class="mit__citafuente">${c.fuente}</p>${
              c.qr !== undefined
                ? `<div class="mit__qr"><span class="mit__qrcod">${qrSvg(c.qr || 'https://web.archive.org/')}</span><span class="mit__qrtxt">${t.qr ?? ''}</span></div>`
                : ''
            }</div></div>`,
        )
        .join('');
      this.#set('epigrafe', m.imagen.epigrafe ?? '');
      if (!immediate) {
        gsap.fromTo(cita, { autoAlpha: 0, y: baja ? -16 : 16 }, { autoAlpha: 1, y: 0, duration: MOTION.dur.entrada, ease: MOTION.ease.firme, clearProps: 'all' });
      }
      return;
    }
    // Con `imagenesPendientes`, el lugar de la foto se ve aunque falte el
    // archivo: recuadro vacío y el epígrafe previsto, para discutir el layout.
    const pendiente = !src && Boolean(this.#data.imagenesPendientes);
    card.dataset.foto = String(Boolean(src) || pendiente);
    figura.hidden = !src && !pendiente;
    figura.dataset.pendiente = String(pendiente);
    img.hidden = !src;
    if (pendiente) this.#set('epigrafe', m.imagen?.epigrafe ?? '');
    figura.querySelector('.mit__ampliar').hidden = !src || !this.#data.visor;
    // Recuadro fijo 4:3: las fotos lo llenan (con un encuadre opcional) y los
    // documentos y mapas entran completos sobre fondo oscuro.
    figura.dataset.ajuste = m.imagen?.ajuste === 'contener' ? 'contener' : 'cubrir';
    img.style.objectPosition = m.imagen?.encuadre ?? '';
    if (!src) return;
    img.src = fotoDe(src);
    figura.querySelector('.mit__fondo').style.backgroundImage = `url("${img.src}")`;
    img.alt = m.imagen.epigrafe ?? '';
    this.#set('epigrafe', m.imagen.epigrafe);
    if (immediate) return;
    const foto = figura.querySelector('.mit__foto');
    gsap.killTweensOf([foto, img]);
    gsap.fromTo(
      foto,
      { clipPath: baja ? 'inset(0% 0% 100% 0%)' : 'inset(100% 0% 0% 0%)' },
      { clipPath: 'inset(0% 0% 0% 0%)', duration: MOTION.dur.entrada, ease: MOTION.ease.firme, clearProps: 'clipPath' },
    );
    gsap.fromTo(img, { scale: 1.06 }, { scale: 1, duration: MOTION.dur.largo, ease: MOTION.ease.sale, clearProps: 'scale' });
  }

  /** @param {boolean} [immediate] */
  #pintarBloques(immediate = false) {
    const t = this.#data.ui;
    const abiertos = this.#abiertos[this.#index];
    const bloques = [...this.el.querySelectorAll('.mit__bloque')];
    bloques.forEach((b, i) => {
      b.dataset.on = String(i < abiertos);
    });
    const total = bloques.length;
    [...this.el.querySelectorAll('.mit__pasos li')].forEach((li, i) => {
      li.hidden = i >= total;
      li.dataset.on = String(i < abiertos);
    });

    const completo = abiertos >= total;
    const btn = this.el.querySelector('[data-act="revelar"]');
    // Con una sola linea escrita no hay nada que revelar: el botón sobra.
    // Leído todo, el botón también se va: una caja apagada parecía un botón
    // roto. Queda la marca de completo junto a los pasos.
    btn.hidden = total <= 1 || completo;
    btn.textContent = t.reveal;
    const listo = this.el.querySelector('.mit__listo');
    const recien = completo && listo.hidden && !immediate;
    listo.hidden = !(completo && total > 1);
    if (recien && !listo.hidden) dibujar(listo);

    // Después de acomodar el botón: lo que ocupa cambia lo que entra.
    this.#plegar();

    if (!immediate && bloques[abiertos - 1]) {
      dibujar(bloques[abiertos - 1]);
      gsap.fromTo(
        bloques[abiertos - 1],
        { opacity: 0, y: 16 },
        { opacity: 1, y: 0, duration: MOTION.dur.entrada, ease: MOTION.ease.sale },
      );
    }
  }

  /**
   * Si los bloques abiertos no entran en el lienzo, los anteriores se pliegan
   * a dos renglones, del más viejo al más nuevo, y si hace falta quedan solo
   * con su rótulo. El último abierto queda
   * siempre entero: es el que se está leyendo. Sin esto los casos del eje 7,
   * los de texto más largo, empujaban el "Por qué" fuera de la pantalla.
   */
  #plegar() {
    const card = this.el.querySelector('.mit__card');
    const abiertos = [...this.el.querySelectorAll('.mit__bloque[data-on="true"]')];
    for (const b of abiertos) b.dataset.plegado = 'false';
    const limite = this.el.getBoundingClientRect().bottom;
    const sobra = () => card.getBoundingClientRect().bottom > limite + 1;
    const acciones = this.el.querySelector('.mit__acciones');
    acciones.dataset.sobra = 'false';
    const viejos = abiertos.slice(0, -1);
    // Primero a dos renglones; si igual no entra, solo queda el rótulo.
    for (const nivel of ['true', 'rotulo']) {
      for (const b of viejos) {
        if (!sobra()) return;
        b.dataset.plegado = nivel;
      }
    }
    // Último recurso, con todo leído: el botón ya no hace nada y se va.
    const total = this.#bloquesDe().length;
    if (sobra() && this.#abiertos[this.#index] >= total) acciones.dataset.sobra = 'true';
  }

  /**
   * La imagen a pantalla completa, con puntos para tocar. Cada punto explica
   * una parte de la imagen; girar el marcador los recorre en orden.
   */
  #abrirVisor() {
    const m = this.#mito;
    const src = m?.imagen?.src;
    if (!src) return;
    const t = this.#data.ui;
    const visor = this.el.querySelector('.mit__visor');
    visor.querySelector('img').src = fotoDe(src);
    const puntos = (m.imagen.puntos ?? []).filter((p) => p.x != null && p.y != null);
    const capa = visor.querySelector('.mit__puntos');
    capa.replaceChildren();
    puntos.forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mit__pt';
      b.dataset.index = String(i);
      b.style.left = `${p.x * 100}%`;
      b.style.top = `${p.y * 100}%`;
      b.innerHTML = `<span>${i + 1}</span>`;
      capa.append(b);
    });
    this.#set('visorEpigrafe', m.imagen.epigrafe);
    this.#set('visorHint', puntos.length ? t.puntosHint : '');
    this.#punto = -1;
    this.#set('puntoNum', '');
    this.#set('puntoTit', '');
    this.#set('puntoTxt', '');
    this.#visorAbierto = true;
    visor.hidden = false;
    gsap.fromTo(visor, { opacity: 0 }, { opacity: 1, duration: MOTION.dur.escena, ease: MOTION.ease.sale });
  }

  /** @param {boolean} [immediate] */
  #cerrarVisor(immediate = false) {
    const visor = this.el.querySelector('.mit__visor');
    this.#visorAbierto = false;
    gsap.killTweensOf(visor);
    if (immediate) {
      visor.hidden = true;
      return;
    }
    gsap.to(visor, {
      opacity: 0,
      duration: MOTION.dur.paso,
      ease: MOTION.ease.sale,
      onComplete: () => {
        visor.hidden = true;
      },
    });
  }

  /** @param {number} i */
  #elegirPunto(i) {
    const puntos = (this.#mito?.imagen?.puntos ?? []).filter((p) => p.x != null && p.y != null);
    const p = puntos[i];
    if (!p) return;
    this.#punto = i;
    this.#set('visorHint', '');
    this.#set('puntoNum', String(i + 1).padStart(2, '0'));
    this.#set('puntoTit', p.titulo);
    this.#set('puntoTxt', p.texto);
    for (const b of this.el.querySelectorAll('.mit__pt')) b.dataset.on = String(Number(b.dataset.index) === i);
    gsap.fromTo(
      this.el.querySelector('.mit__punto'),
      { opacity: 0.2, y: 8 },
      { opacity: 1, y: 0, duration: MOTION.dur.paso, ease: MOTION.ease.sale, overwrite: true },
    );
  }

  #revelar() {
    if (this.#mito?.vacio) return;
    const total = this.#bloquesDe().length;
    if (this.#abiertos[this.#index] >= total) return;
    this.#abiertos[this.#index] += 1;
    this.#pintarBloques();
    const tick = this.el.querySelector(`.mit__ticks li[data-index="${this.#index}"]`);
    if (tick) tick.dataset.leido = String(this.#abiertos[this.#index] >= total);
  }

  /** Girar para el otro lado cierra el ultimo bloque: el gesto es reversible. */
  #ocultar() {
    if (this.#mito?.vacio) return;
    if (this.#abiertos[this.#index] <= 1) return;
    this.#abiertos[this.#index] -= 1;
    this.#pintarBloques(true);
    const tick = this.el.querySelector(`.mit__ticks li[data-index="${this.#index}"]`);
    if (tick) tick.dataset.leido = 'false';
  }
}
