/* ==========================================================
   SmartFit - Lógica de la aplicación (JavaScript ES6)
   Cada página declara <body data-page="..."> y se inicializa
   con la función correspondiente.
   ========================================================== */
"use strict";

const { GIMNASIOS, MUSCULOS, ESPACIOS, EJERCICIOS, EQUIPOS, PROMO, PLANES, BENEFICIOS, ENTRENADORES, PROMOCIONES } = window.DATA;

/* ---------- Utilidades ---------- */
const $ = (selector, ctx = document) => ctx.querySelector(selector);
const $$ = (selector, ctx = document) => [...ctx.querySelectorAll(selector)];

const esc = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* Estado persistente (localStorage con try/catch por si está bloqueado) */
const KEY = "smartfit_estado";
const Estado = {
  leer() {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || {};
    } catch {
      return {};
    }
  },
  guardar(parcial) {
    this.reemplazar({ ...this.leer(), ...parcial });
  },
  reemplazar(objeto) {
    try {
      localStorage.setItem(KEY, JSON.stringify(objeto));
    } catch {
      /* sin almacenamiento: la app sigue funcionando por query params */
    }
  },
  borrar() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* nada que borrar */
    }
  }
};

/* ---------- Usuarios y sesión (login simulado con localStorage) ----------
   No hay servidor: las cuentas se guardan en el navegador.
   La contraseña NUNCA se guarda tal cual, solo su hash SHA-256. */
const KEY_USUARIOS = "smartfit_usuarios";
const KEY_SESION = "smartfit_sesion";

const leerJSON = (clave, porDefecto) => {
  try {
    return JSON.parse(localStorage.getItem(clave)) || porDefecto;
  } catch {
    return porDefecto;
  }
};
const escribirJSON = (clave, valor) => {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
    return true;
  } catch {
    return false;
  }
};

const Usuarios = {
  todos: () => leerJSON(KEY_USUARIOS, {}),
  buscar(correo) {
    return this.todos()[correo] || null;
  },
  crear(correo, hash) {
    const lista = this.todos();
    lista[correo] = { correo, hash, creado: new Date().toISOString() };
    return escribirJSON(KEY_USUARIOS, lista);
  },
  actualizar(correo, cambios) {
    const lista = this.todos();
    if (!lista[correo]) return;
    lista[correo] = { ...lista[correo], ...cambios };
    escribirJSON(KEY_USUARIOS, lista);
  }
};

const Sesion = {
  correo: () => leerJSON(KEY_SESION, null),
  usuario() {
    const correo = this.correo();
    return correo ? Usuarios.buscar(correo) : null;
  },
  iniciar(usuario) {
    escribirJSON(KEY_SESION, usuario.correo);
    /* El estado de la app pasa a ser el de este usuario */
    Estado.reemplazar({ correo: usuario.correo, perfil: usuario.perfil, plan: usuario.plan });
  },
  cerrar() {
    try {
      localStorage.removeItem(KEY_SESION);
    } catch {
      /* sin almacenamiento */
    }
    Estado.borrar();
  }
};

/* Nombre para el saludo: el del perfil o, si aún no lo llena, lo que va antes de la @ */
const nombreVisible = (usuario) =>
  (usuario.perfil && usuario.perfil.nombre) || usuario.correo.split("@")[0];

/* Hash SHA-256 de la contraseña (usa el correo como "sal").
   crypto.subtle solo existe en https o localhost; si no está, usamos un hash simple. */
async function hashear(correo, password) {
  const texto = `${correo}:${password}`;
  if (window.crypto && crypto.subtle) {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
    return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  let h = 5381;
  for (const c of texto) h = ((h << 5) + h + c.codePointAt(0)) >>> 0;
  return "simple-" + h.toString(16);
}

/* Páginas que solo se ven con la sesión iniciada */
const PAGINAS_PRIVADAS = ["datos", "rutina", "musculos", "espacios", "ubicate", "ejercicios"];

const param = (nombre) => new URLSearchParams(location.search).get(nombre);

const musculoActual = () => {
  const id = param("musculo") || Estado.leer().musculo || "gluteos";
  return MUSCULOS.find((m) => m.id === id) || MUSCULOS[0];
};

/* ---------- Validadores ---------- */
/* Correo: usuario@dominio y solo terminaciones conocidas
   (.com, .pe, .com.pe, .edu.pe, .gob.pe, .net, .org). Rechaza cosas como ".tod" */
const validarCorreo = (v) =>
  /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|pe|com\.pe|edu\.pe|gob\.pe|net|org)$/i.test(v.trim()) &&
  !/\.\./.test(v);
const MENSAJE_CORREO = "Ingresa un correo válido que termine en .com, .pe, .net u .org (ejemplo: nombre@gmail.com).";
const validarPassword = (v) => v.length >= 8 && /[A-Za-z]/.test(v) && /\d/.test(v);
const enRango = (v, min, max) => v !== "" && Number.isFinite(+v) && +v >= min && +v <= max;

function marcarCampo(input, esValido, mensaje, errorEl) {
  input.setAttribute("aria-invalid", String(!esValido));
  input.classList.toggle("valido", esValido);
  if (errorEl) errorEl.textContent = esValido ? "" : mensaje;
  return esValido;
}

/* ---------- Navegación (común a todas las páginas) ---------- */
function iniciarNavegacion() {
  const boton = $(".nav-toggle");
  const nav = $("#nav-principal");
  if (boton && nav) {
    boton.addEventListener("click", () => {
      const abierto = nav.classList.toggle("abierto");
      boton.setAttribute("aria-expanded", String(abierto));
    });
  }
  const anio = $("#anio");
  if (anio) anio.textContent = new Date().getFullYear();

  /* Con sesión iniciada: "¡Inscríbete ya!" se cambia por el saludo y "Cerrar sesión" */
  const usuario = Sesion.usuario();
  const btnInscribete = $(".nav-principal .btn-nav");
  if (usuario && btnInscribete) {
    const li = btnInscribete.closest("li");
    li.outerHTML = `
      <li class="nav-usuario">Hola, <strong>${esc(nombreVisible(usuario))}</strong></li>
      <li><button type="button" class="btn-nav btn-salir" id="btn-salir">Cerrar sesión</button></li>`;
    $("#btn-salir").addEventListener("click", () => {
      Sesion.cerrar();
      location.href = "index.html";
    });
  }

  /* Botones "Mostrar / Ocultar" contraseña (en cualquier página que los tenga) */
  $$(".ver-password").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = $("#" + btn.getAttribute("aria-controls"));
      const mostrar = input.type === "password";
      input.type = mostrar ? "text" : "password";
      btn.textContent = mostrar ? "Ocultar" : "Mostrar";
      btn.setAttribute("aria-pressed", String(mostrar));
    });
  });
}

/* Mensajes de estado (verde = ok, rojo = error) */
function mostrarEstado(el, texto, tipo = "ok") {
  el.innerHTML = texto;
  el.classList.toggle("es-error", tipo === "error");
  el.classList.add("visible");
}

/* ---------- Inicio ---------- */
function iniciarInicio() {
  const usuario = Sesion.usuario();
  if (!usuario) return;
  $("#titulo-hero").textContent = `¡Hola, ${nombreVisible(usuario)}!`;
  const boton = $(".hero-texto .btn");
  boton.textContent = "Ir a Tu espacio";
  boton.href = usuario.perfil ? "rutina.html" : "datos.html";
}

/* ---------- Registro e inicio de sesión ---------- */
function iniciarRegistro() {
  const tabs = $$("[role='tab']");
  const titulo = $("#titulo-registro");
  const aviso = $("#aviso-acceso");

  /* Pestañas: Registrarme / Iniciar sesión */
  const mostrarPestana = (modo) => {
    tabs.forEach((tab) => {
      const activa = tab.dataset.modo === modo;
      tab.setAttribute("aria-selected", String(activa));
      tab.tabIndex = activa ? 0 : -1;
      $("#" + tab.getAttribute("aria-controls")).hidden = !activa;
    });
    titulo.textContent = modo === "login" ? "Inicia sesión con tu correo" : "Regístrate con tu correo";
  };
  tabs.forEach((tab) => tab.addEventListener("click", () => mostrarPestana(tab.dataset.modo)));

  /* Llegó aquí desde una página privada o desde "Elegir plan" */
  const motivo = param("aviso");
  if (motivo === "privado") mostrarEstado(aviso, "Inicia sesión para entrar a <strong>Tu espacio</strong>.", "error");
  if (motivo === "plan") mostrarEstado(aviso, "Crea tu cuenta o inicia sesión para elegir un plan.", "error");

  const yaConectado = Sesion.usuario();
  if (yaConectado) {
    mostrarEstado(aviso, `Ya iniciaste sesión como <strong>${esc(yaConectado.correo)}</strong>. <a href="rutina.html">Ir a Tu espacio</a>`);
  }
  mostrarPestana(param("modo") === "login" ? "login" : "registro");

  /* ----- Formulario de registro ----- */
  const formReg = $("#form-registro");
  const correo = $("#correo");
  const pass = $("#password");
  const confirmar = $("#confirmar");
  const estadoReg = $("#estado-registro");

  const checkCorreo = () => marcarCampo(correo, validarCorreo(correo.value), MENSAJE_CORREO, $("#error-correo"));
  const checkPass = () =>
    marcarCampo(pass, validarPassword(pass.value), "Mínimo 8 caracteres, con al menos una letra y un número.", $("#error-password"));
  const checkConfirmar = () =>
    marcarCampo(confirmar, confirmar.value !== "" && confirmar.value === pass.value, "Las contraseñas no coinciden.", $("#error-confirmar"));

  correo.addEventListener("blur", checkCorreo);
  pass.addEventListener("blur", checkPass);
  confirmar.addEventListener("blur", checkConfirmar);
  confirmar.addEventListener("input", () => { if (confirmar.value.length >= pass.value.length) checkConfirmar(); });

  formReg.addEventListener("submit", async (e) => {
    e.preventDefault();
    const okCorreo = checkCorreo();
    const okPass = checkPass();
    const okConf = checkConfirmar();
    if (!okCorreo || !okPass || !okConf) {
      (!okCorreo ? correo : !okPass ? pass : confirmar).focus();
      return;
    }

    const email = correo.value.trim().toLowerCase();
    if (Usuarios.buscar(email)) {
      marcarCampo(correo, false, "Este correo ya está registrado.", $("#error-correo"));
      mostrarEstado(estadoReg, 'Ya existe una cuenta con ese correo. <button type="button" class="link-boton" id="ir-login">Inicia sesión aquí</button>', "error");
      $("#ir-login").addEventListener("click", () => {
        $("#login-correo").value = email;
        mostrarPestana("login");
        $("#login-password").focus();
      });
      return;
    }

    if (!Usuarios.crear(email, await hashear(email, pass.value))) {
      mostrarEstado(estadoReg, "Tu navegador no permite guardar datos. Prueba en otra ventana que no sea de incógnito.", "error");
      return;
    }
    Sesion.iniciar(Usuarios.buscar(email));
    mostrarEstado(estadoReg, "¡Registro exitoso! Redirigiendo a tus datos…");
    setTimeout(() => (location.href = "datos.html"), 900);
  });

  /* ----- Formulario de inicio de sesión ----- */
  const formLogin = $("#form-login");
  const lCorreo = $("#login-correo");
  const lPass = $("#login-password");
  const estadoLogin = $("#estado-login");

  const checkLCorreo = () => marcarCampo(lCorreo, validarCorreo(lCorreo.value), MENSAJE_CORREO, $("#error-login-correo"));
  const checkLPass = () => marcarCampo(lPass, lPass.value !== "", "Escribe tu contraseña.", $("#error-login-password"));
  lCorreo.addEventListener("blur", checkLCorreo);

  formLogin.addEventListener("submit", async (e) => {
    e.preventDefault();
    const okCorreo = checkLCorreo();
    const okPass = checkLPass();
    if (!okCorreo || !okPass) {
      (okCorreo ? lPass : lCorreo).focus();
      return;
    }

    const email = lCorreo.value.trim().toLowerCase();
    const usuario = Usuarios.buscar(email);
    if (!usuario || usuario.hash !== (await hashear(email, lPass.value))) {
      lPass.setAttribute("aria-invalid", "true");
      lPass.classList.remove("valido");
      mostrarEstado(estadoLogin, "Correo o contraseña incorrectos. Si aún no tienes cuenta, regístrate primero.", "error");
      lPass.select();
      return;
    }

    Sesion.iniciar(usuario);
    mostrarEstado(estadoLogin, `¡Bienvenido de nuevo, ${esc(nombreVisible(usuario))}! Entrando…`);
    setTimeout(() => (location.href = usuario.perfil ? "rutina.html" : "datos.html"), 900);
  });

  /* "¿Olvidaste tu contraseña?" (simulado: no se envían correos de verdad) */
  $("#btn-olvido").addEventListener("click", () => {
    if (!validarCorreo(lCorreo.value)) {
      checkLCorreo();
      lCorreo.focus();
      mostrarEstado(estadoLogin, "Escribe tu correo primero y te enviaremos el enlace para recuperar tu contraseña.", "error");
    } else {
      mostrarEstado(estadoLogin, `Si ${esc(lCorreo.value.trim())} está registrado, recibirás un enlace para restablecer tu contraseña.`);
    }
  });
}

/* ---------- Datos personales ---------- */
function iniciarDatos() {
  const form = $("#form-datos");
  const lista = $("#errores-datos");
  const reglas = [
    { id: "nombre", etiqueta: "Nombre", ok: (v) => v.trim().length >= 2 && /^[\p{L}\s'.-]+$/u.test(v.trim()), msg: "Escribe tu nombre (solo letras, mínimo 2)." },
    { id: "peso", etiqueta: "Peso", ok: (v) => enRango(v, 30, 300), msg: "El peso debe estar entre 30 y 300 kg." },
    { id: "altura", etiqueta: "Altura", ok: (v) => enRango(v, 100, 250), msg: "La altura debe estar entre 100 y 250 cm." },
    { id: "edad", etiqueta: "Edad", ok: (v) => enRango(v, 14, 99) && Number.isInteger(+v), msg: "La edad debe ser un número entero entre 14 y 99." }
  ];

  /* Rellenar con datos previos si existen */
  const previo = Estado.leer().perfil;
  if (previo) reglas.forEach(({ id }) => { if (previo[id] !== undefined) $("#" + id).value = previo[id]; });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    lista.innerHTML = "";
    const perfil = {};
    let primerError = null;

    reglas.forEach(({ id, ok, msg }) => {
      const input = $("#" + id);
      const valido = ok(input.value);
      input.setAttribute("aria-invalid", String(!valido));
      if (valido) {
        perfil[id] = id === "nombre" ? input.value.trim() : +input.value;
      } else {
        lista.insertAdjacentHTML("beforeend", `<li>${esc(msg)}</li>`);
        primerError = primerError || input;
      }
    });

    if (primerError) return primerError.focus();

    Estado.guardar({ perfil });
    const correo = Sesion.correo();
    if (correo) Usuarios.actualizar(correo, { perfil }); /* el perfil queda guardado en su cuenta */
    location.href = "gimnasios.html";
  });
}

/* ---------- Catálogo de gimnasios (dinámico + filtro) ---------- */
function iniciarGimnasios() {
  const contenedor = $("#lista-gimnasios");
  const filtros = $("#filtros-zona");
  const zonas = ["Todos", ...new Set(GIMNASIOS.map((g) => g.zona))];
  const elegido = Estado.leer().gimnasio;
  let zonaActiva = "Todos";

  const pintar = () => {
    const visibles = GIMNASIOS.filter((g) => zonaActiva === "Todos" || g.zona === zonaActiva);
    contenedor.innerHTML = visibles.length
      ? visibles.map((g) => `
        <article class="card ${g.id === elegido ? "seleccionada" : ""}">
          <img class="card-foto" src="${esc(g.imagen)}" alt="Interior del gimnasio ${esc(g.nombre)}" loading="lazy" width="600" height="300">
          <div class="card-cuerpo">
            <h3>${esc(g.nombre)}</h3>
            <p>${esc(g.direccion)}</p>
            <a href="rutina.html" data-gimnasio="${esc(g.id)}">Ver gimnasio</a>
            <div class="etiqueta-promo">${esc(PROMO)}</div>
          </div>
        </article>`).join("")
      : `<p class="sin-resultados">No hay gimnasios en esta zona.</p>`;
  };

  filtros.innerHTML = zonas
    .map((z) => `<button type="button" class="chip" aria-pressed="${z === zonaActiva}" data-zona="${esc(z)}">${esc(z)}</button>`)
    .join("");

  filtros.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    zonaActiva = chip.dataset.zona;
    $$(".chip", filtros).forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
    pintar();
  });

  /* Guardar el gimnasio elegido antes de navegar */
  contenedor.addEventListener("click", (e) => {
    const enlace = e.target.closest("[data-gimnasio]");
    if (enlace) Estado.guardar({ gimnasio: enlace.dataset.gimnasio });
  });

  pintar();
}

/* ---------- Elegir tren inferior / superior ---------- */
function iniciarRutina() {
  const { perfil } = Estado.leer();
  const saludo = $("#saludo");
  if (saludo && perfil && perfil.nombre) saludo.textContent = `Hola, ${perfil.nombre}`;

  $$("[data-grupo]").forEach((enlace) =>
    enlace.addEventListener("click", () => Estado.guardar({ grupo: enlace.dataset.grupo }))
  );
}

/* ---------- Selección de rutina (simulación: solo botones) ---------- */
/* Orden igual al del prototipo, fila por fila */
const ORDEN_RUTINAS = [
  "gluteos", "espalda", "biceps",
  "cuadriceps", "hombro", "pecho",
  "abductores", "triceps", "aductores",
  "femoral", "pantorrilla"
];

function iniciarMusculos() {
  const contenedor = $("#grid-musculos");
  const estado = $("#estado-rutina");
  const continuar = $("#btn-continuar");

  contenedor.innerHTML = ORDEN_RUTINAS
    .map((id) => MUSCULOS.find((m) => m.id === id))
    .map((m) => `<button type="button" class="btn-musculo" aria-pressed="false" data-musculo="${esc(m.id)}">Rutina de ${esc(m.nombre.toLowerCase())}</button>`)
    .join("");

  /* Al tocar un botón solo se resalta; no cambia de pantalla */
  contenedor.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-musculo]");
    if (!btn) return;
    $$(".btn-musculo", contenedor).forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
    const musculo = MUSCULOS.find((m) => m.id === btn.dataset.musculo);
    Estado.guardar({ musculo: musculo.id });
    estado.textContent = `Rutina seleccionada: ${musculo.nombre}`;
    continuar.href = `espacios.html?musculo=${encodeURIComponent(musculo.id)}`;
    continuar.hidden = false;
  });
}

/* ---------- Espacios del gimnasio ---------- */
function iniciarEspacios() {
  const musculo = musculoActual();
  $("#titulo-musculo").textContent = `Rutina de ${musculo.nombre.toLowerCase()}`;
  $("#texto-espacios").textContent = `Escoge uno de estos espacios para realizar una rutina de ${musculo.nombre.toLowerCase()} eficiente:`;

  const contenedor = $("#grid-espacios");
  contenedor.innerHTML = ESPACIOS.map((e) => `
    <button type="button" class="espacio" data-espacio="${esc(e.id)}" aria-label="${esc(e.nombre)}">
      <span class="espacio-fondo" style="background:${e.color}"></span>
      <span class="espacio-titulo"><strong>${esc(e.nombre)}</strong><span>${esc(e.detalle)}</span></span>
    </button>`).join("");

  contenedor.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-espacio]");
    if (!btn) return;
    Estado.guardar({ musculo: musculo.id, espacio: btn.dataset.espacio });
    location.href = `ubicate.html?musculo=${encodeURIComponent(musculo.id)}`;
  });
}

/* ---------- Ubícate ---------- */
function iniciarUbicate() {
  const musculo = musculoActual();
  const estado = Estado.leer();
  const espacio = ESPACIOS.find((e) => e.id === estado.espacio) || ESPACIOS[0];
  const gimnasio = GIMNASIOS.find((g) => g.id === estado.gimnasio);

  $("#titulo-musculo").textContent = `Rutina de ${musculo.nombre.toLowerCase()}`;
  $("#nombre-espacio").textContent = espacio.nombre;
  $("#detalle-espacio").textContent = gimnasio
    ? `${espacio.detalle} · ${gimnasio.nombre}`
    : espacio.detalle;
  $(".plano").style.backgroundColor = "#1b1b1b";
  $("#btn-empezar").href = `ejercicios.html?musculo=${encodeURIComponent(musculo.id)}`;
}

/* ---------- Ejercicios ---------- */
function iniciarEjercicios() {
  const musculo = musculoActual();
  const todos = EJERCICIOS[musculo.id] || [];
  const hechos = new Set(Estado.leer().hechos || []);
  let filtro = "todos";
  let seleccionado = null;

  $("#titulo-musculo").textContent = `Ejercicios de ${musculo.nombre.toLowerCase()}`;

  const lista = $("#lista-ejercicios");
  const detalle = $("#detalle-ejercicio");
  const filtros = $("#filtros-equipo");

  /* Chips solo para los equipos que existen en esta rutina */
  const disponibles = ["todos", ...new Set(todos.map((x) => x.equipo))];
  filtros.innerHTML = disponibles
    .map((id) => `<button type="button" class="chip" aria-pressed="${id === filtro}" data-equipo="${id}">${EQUIPOS[id]}</button>`)
    .join("");

  const pintarLista = () => {
    const visibles = todos.filter((x) => filtro === "todos" || x.equipo === filtro);
    lista.innerHTML = visibles.map((x) => `
      <li>
        <button type="button" class="ejercicio-item" data-id="${esc(x.id)}" aria-pressed="${x.id === seleccionado}">
          <span>${hechos.has(x.id) ? "✓ " : ""}${esc(x.nombre)}</span>
          <small>${esc(x.series)}</small>
        </button>
      </li>`).join("");
  };

  const pintarDetalle = () => {
    const ej = todos.find((x) => x.id === seleccionado);
    if (!ej) {
      detalle.innerHTML = `<h2>Elige un ejercicio</h2><p>Toca uno de la lista para ver cómo se hace paso a paso.</p>`;
      return;
    }
    const hecho = hechos.has(ej.id);
    detalle.innerHTML = `
      <h2>${esc(ej.nombre)}</h2>
      <ul class="meta-ejercicio">
        <li>${esc(EQUIPOS[ej.equipo])}</li>
        <li>${esc(ej.series)}</li>
      </ul>
      <ol>${ej.pasos.map((p) => `<li>${esc(p)}</li>`).join("")}</ol>
      <button type="button" class="btn ${hecho ? "btn-gris" : ""}" id="btn-hecho">${hecho ? "Desmarcar como hecho" : "Marcar como hecho"}</button>`;
  };

  filtros.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    filtro = chip.dataset.equipo;
    $$(".chip", filtros).forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
    pintarLista();
  });

  lista.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-id]");
    if (!btn) return;
    seleccionado = btn.dataset.id;
    pintarLista();
    pintarDetalle();
  });

  detalle.addEventListener("click", (e) => {
    if (!e.target.closest("#btn-hecho")) return;
    hechos.has(seleccionado) ? hechos.delete(seleccionado) : hechos.add(seleccionado);
    Estado.guardar({ hechos: [...hechos] });
    pintarLista();
    pintarDetalle();
  });

  /* Diálogo de ayuda */
  const dialogo = $("#dialogo-ayuda");
  $("#btn-ayuda").addEventListener("click", () => dialogo.showModal());
  $("#cerrar-ayuda").addEventListener("click", () => dialogo.close());

  pintarLista();
  pintarDetalle();
}

/* ---------- Planes (Plan Smart vs Plan Black) ---------- */
function iniciarPlanes() {
  const contenedor = $("#grid-planes");
  const tabla = $("#tabla-planes");
  const estado = $("#estado-plan");
  const usuario = Sesion.usuario();
  let planActual = usuario && usuario.plan;

  const pintarPlanes = () => {
    contenedor.innerHTML = PLANES.map((p) => `
      <article class="plan ${p.destacado ? "plan-destacado" : ""} ${p.id === planActual ? "plan-elegido" : ""}">
        ${p.destacado ? '<span class="plan-cinta">El más elegido</span>' : ""}
        <h2>${esc(p.nombre)}</h2>
        <p class="plan-precio">${esc(p.precio)} <small>${esc(p.periodo)}</small></p>
        <p>${esc(p.resumen)}</p>
        <button type="button" class="btn ${p.id === planActual ? "btn-gris" : ""}" data-plan="${esc(p.id)}">
          ${p.id === planActual ? "Tu plan actual" : "Elegir " + esc(p.nombre)}
        </button>
      </article>`).join("");
  };

  const icono = (incluido) =>
    incluido
      ? '<span class="si" aria-label="Incluido">✓</span>'
      : '<span class="no" aria-label="No incluido">✗</span>';

  tabla.innerHTML = `
    <thead><tr><th scope="col">Beneficio</th>${PLANES.map((p) => `<th scope="col">${esc(p.nombre)}</th>`).join("")}</tr></thead>
    <tbody>${BENEFICIOS.map((b) => `
      <tr><th scope="row">${esc(b.texto)}</th>${PLANES.map((p) => `<td>${icono(b[p.id])}</td>`).join("")}</tr>`).join("")}
    </tbody>`;

  contenedor.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-plan]");
    if (!btn) return;
    if (!usuario) {
      location.href = "registro.html?aviso=plan";
      return;
    }
    planActual = btn.dataset.plan;
    Usuarios.actualizar(usuario.correo, { plan: planActual });
    Estado.guardar({ plan: planActual });
    const plan = PLANES.find((p) => p.id === planActual);
    mostrarEstado(estado, `¡Listo! Elegiste el <strong>${esc(plan.nombre)}</strong>. Lo verás aquí cada vez que inicies sesión.`);
    pintarPlanes();
  });

  pintarPlanes();
}

/* ---------- Nuestro equipo Smart ---------- */
function iniciarEquipo() {
  const contenedor = $("#grid-equipo");
  const filtros = $("#filtros-especialidad");
  const especialidades = ["Todos", ...new Set(ENTRENADORES.map((t) => t.especialidad))];
  let activa = "Todos";

  const iniciales = (nombre) => nombre.split(" ").map((p) => p[0]).slice(0, 2).join("");

  const pintar = () => {
    contenedor.innerHTML = ENTRENADORES
      .filter((t) => activa === "Todos" || t.especialidad === activa)
      .map((t) => `
        <article class="card entrenador">
          <div class="avatar" aria-hidden="true">${esc(iniciales(t.nombre))}</div>
          <div class="card-cuerpo">
            <h3>${esc(t.nombre)}</h3>
            <p class="especialidad">${esc(t.especialidad)}</p>
            <p>📍 ${esc(t.sede)} · ${t.experiencia} años de experiencia</p>
            <blockquote>“${esc(t.frase)}”</blockquote>
          </div>
        </article>`).join("");
  };

  filtros.innerHTML = especialidades
    .map((e) => `<button type="button" class="chip" aria-pressed="${e === activa}" data-especialidad="${esc(e)}">${esc(e)}</button>`)
    .join("");

  filtros.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    activa = chip.dataset.especialidad;
    $$(".chip", filtros).forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
    pintar();
  });

  pintar();
}

/* ---------- Promociones ---------- */
function iniciarPromociones() {
  const contenedor = $("#grid-promos");
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const DIA = 24 * 60 * 60 * 1000;

  /* Días que faltan para el vencimiento (negativo = ya venció) */
  const promos = PROMOCIONES.map((p) => {
    const vence = new Date(p.vence + "T00:00:00");
    return { ...p, fecha: vence, dias: Math.round((vence - hoy) / DIA) };
  }).sort((a, b) => (a.dias < 0) - (b.dias < 0) || a.dias - b.dias); /* vigentes primero */

  const textoVence = (d) =>
    d < 0 ? "Promoción vencida" : d === 0 ? "¡Vence hoy!" : d === 1 ? "Vence mañana" : `Vence en ${d} días`;
  const formatoFecha = (f) => f.toLocaleDateString("es-PE", { day: "numeric", month: "long", year: "numeric" });

  contenedor.innerHTML = promos.map((p) => `
    <article class="card promo ${p.dias < 0 ? "promo-vencida" : ""}">
      <div class="card-cuerpo">
        <span class="promo-plazo ${p.dias >= 0 && p.dias <= 7 ? "urgente" : ""}">${textoVence(p.dias)}</span>
        <h3>${esc(p.titulo)}</h3>
        <p>${esc(p.detalle)}</p>
        <p class="promo-fecha">Válido hasta el ${formatoFecha(p.fecha)}</p>
        <div class="promo-codigo">
          <code>${esc(p.codigo)}</code>
          <button type="button" class="btn btn-chico" data-codigo="${esc(p.codigo)}" ${p.dias < 0 ? "disabled" : ""}>Copiar código</button>
        </div>
      </div>
    </article>`).join("");

  contenedor.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-codigo]");
    if (!btn) return;
    try {
      await navigator.clipboard.writeText(btn.dataset.codigo);
      btn.textContent = "¡Copiado!";
    } catch {
      btn.textContent = btn.dataset.codigo; /* sin portapapeles: al menos se ve el código */
    }
    setTimeout(() => (btn.textContent = "Copiar código"), 1800);
  });
}

/* ---------- Arranque ---------- */
const paginas = {
  inicio: iniciarInicio,
  planes: iniciarPlanes,
  equipo: iniciarEquipo,
  promociones: iniciarPromociones,
  registro: iniciarRegistro,
  datos: iniciarDatos,
  gimnasios: iniciarGimnasios,
  rutina: iniciarRutina,
  musculos: iniciarMusculos,
  espacios: iniciarEspacios,
  ubicate: iniciarUbicate,
  ejercicios: iniciarEjercicios
};

document.addEventListener("DOMContentLoaded", () => {
  const pagina = document.body.dataset.page;

  /* Páginas privadas: sin sesión, se va al login */
  if (PAGINAS_PRIVADAS.includes(pagina) && !Sesion.usuario()) {
    location.replace("registro.html?modo=login&aviso=privado");
    return;
  }

  iniciarNavegacion();
  const init = paginas[pagina];
  if (init) init();
});
