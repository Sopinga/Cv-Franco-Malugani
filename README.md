<div align="center">

![Franco Malugani Portfolio — Del código al circuito](assets/readme-banner.svg)

# Franco Malugani Portfolio

**Analista Programador en formación · Salto, Uruguay**

Software, web y microcontroladores. Un portfolio con alma de monitor CRT.

[![Ver portfolio](https://img.shields.io/badge/VER_PORTFOLIO-FFB454?style=for-the-badge&logo=githubpages&logoColor=101010)](https://sopinga.github.io/Franco-Malugani-Portfolio/)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-0A66C2?style=for-the-badge)](https://www.linkedin.com/in/franco-malugani-a0b816398/)
[![Correo](https://img.shields.io/badge/HABLEMOS-242424?style=for-the-badge&logo=gmail&logoColor=FFB454)](mailto:famalugani@gmail.com)
[![Currículum](https://img.shields.io/badge/DESCARGAR_CV-242424?style=for-the-badge&logo=readthedocs&logoColor=FFB454)](cv%20Franco%20Malugani.pdf)

[Sobre mí](#sobre-mí) · [Proyectos](#proyectos) · [El portfolio](#el-portfolio) · [Ejecutarlo](#ejecutarlo-en-local) · [Contacto](#contacto)

</div>

## Sobre mí

Soy Franco Malugani, estudiante de **Analista Programador / Desarrollo de Software en la Universidad Católica del Uruguay**. Me interesa construir soluciones que conecten la lógica del software con problemas concretos, desde una página web hasta un circuito con sensores y motores.

Trabajo con **Python, C# y JavaScript**, desarrollo interfaces con HTML y CSS y tengo formación en bases de datos relacionales, redes y microcontroladores. Aprendo creando proyectos propios y colaborando en proyectos académicos.

> **Del código al circuito.** Abierto a oportunidades para seguir creciendo como desarrollador.

| Área | Tecnologías y herramientas |
| --- | --- |
| Programación | Python · C# · JavaScript |
| Desarrollo web | HTML5 · CSS3 · Web Audio API |
| Datos | MS SQL Server · Bases de datos relacionales |
| Hardware | Arduino UNO · ATmega328P · Sensores y motores |
| Herramientas | Git / GitHub · Visual Studio · GeneXus · MPLAB X IDE |
| Idiomas | Español nativo · Inglés B2 · Portugués básico |

## Proyectos

Una selección de los proyectos presentados en la web:

| Proyecto | Qué construí | Tecnologías |
| --- | --- | --- |
| **[Portfolio CRT](https://sopinga.github.io/Franco-Malugani-Portfolio/)** | Un monitor de tubo interactivo con arranque, controles, efectos VHS y una terminal con comandos. | HTML · CSS · JavaScript · Web Audio |
| **Gestión para tienda en línea** | Aplicación para administrar inventario, pedidos, clientes y seguimiento de ventas. | GeneXus · Bases de datos |
| **Mapa de árboles frutales** | Desarrollo en equipo para ubicar árboles frutales y sus variedades en espacios públicos de Salto. | HTML · CSS · JavaScript |
| **Bot interactivo para Telegram** | Juego competitivo entre dos personas, controlado por comandos y con actualizaciones de la partida en tiempo real. | Telegram · Bots |
| **Sistema de seguridad para PyMEs** | Sistema básico de seguridad basado en un microcontrolador. | ATmega328P · MPLAB X |
| **Clasificador de tapas plásticas** | Clasificación de tapas por color mediante sensores y motores para facilitar su donación. | Arduino UNO · Sensores · Motores |
| **Batalla naval en consola** | Juego en Python con atributos aleatorios para variar cada partida. | Python |

La web incluye descripciones y demostraciones interactivas de estos proyectos. Las demos marcadas como ilustrativas representan su funcionamiento; este repositorio contiene el código del portfolio.

### En desarrollo

- **Sitios web a medida:** diseño, maquetación adaptable e interacción.
- **Gestión de inventario y clientas:** aplicación de escritorio con manejo de saldos.
- **Alternative Reality:** juego de terror de vigilancia con Unity, C#, shaders CCTV y modelos 3D propios.

## El portfolio

La interfaz recrea un **monitor CRT**: se enciende, inicia una secuencia de BIOS y permite recorrer el contenido como si fuera una computadora de otra época.

- **Español e inglés**, con selector de idioma.
- **Fósforo ámbar, verde o blanco**, brillo y ruido ajustables.
- **Terminal interactiva** con comandos, historial y detalles para explorar.
- **Proyectos con demos** y filtros por software, web y hardware.
- **Sonido sintetizado** en el navegador, con control para activarlo o apagarlo.
- **Diseño adaptable**, navegación por teclado y soporte para reducir movimiento.
- **HTML, CSS y JavaScript**, sin frameworks ni proceso de compilación.

Este portfolio fue construido con apoyo de IA para acelerar la iteración del diseño y la implementación.

<details>
<summary><strong>Controles y comandos para explorar</strong></summary>

- Pulsá el botón de encendido para iniciar el monitor; `Esc` salta la secuencia de BIOS.
- Usá las teclas `1` a `6` para recorrer las secciones.
- Ajustá las perillas con el mouse, la rueda o las flechas. El doble clic restablece su valor.
- Probá en la terminal: `ayuda`, `neofetch`, `proyectos`, `abrir naval`, `lluvia` o `sudo contratar franco`.
- Bajá el ruido al mínimo para ver la página sin glitches.
- Abrí el [portfolio en inglés](https://sopinga.github.io/Franco-Malugani-Portfolio/?lang=en) con `?lang=en`.

</details>

## Ejecutarlo en local

```bash
git clone https://github.com/Sopinga/Franco-Malugani-Portfolio.git
cd Franco-Malugani-Portfolio
```

Abrí **`index.html`** en tu navegador. No hace falta instalar dependencias ni compilar.

La fuente VT323 se carga desde Google Fonts. Sin conexión, el sitio utiliza una fuente monoespaciada del sistema.

### Estructura

```text
Franco-Malugani-Portfolio/
├── index.html                 # Estructura y contenido principal
├── css/
│   └── styles.css             # Monitor, efectos y diseño adaptable
├── js/
│   ├── config.js              # Datos de contacto y preferencias
│   ├── i18n.js                # Textos ES/EN, formación y proyectos
│   ├── app.js                 # Navegación y secciones
│   ├── crt.js                 # Encendido, BIOS y efectos del monitor
│   ├── terminal.js            # Terminal interactiva
│   ├── demos.js               # Demostraciones de proyectos
│   └── audio.js               # Sonidos sintetizados
├── assets/                    # Fotos, favicon y portada del README
├── cv Franco Malugani.pdf     # Currículum enlazado desde este README
├── CV_Franco_Malugani.pdf     # Documento conservado del repositorio original
└── README.md
```

### Personalización

| Archivo | Qué cambiar |
| --- | --- |
| [`js/config.js`](js/config.js) | Nombre, correo, redes, idioma, fósforo, sonido y encendido automático. |
| [`js/i18n.js`](js/i18n.js) | Textos en español e inglés, formación, stack y proyectos. |
| [`css/styles.css`](css/styles.css) | Colores, distribución, apariencia del monitor y efectos. |
| [`assets/img/`](assets/img/) | Foto en color y versiones con fósforo. |

## Contacto

¿Tenés una oportunidad o un proyecto para conversar?

**[famalugani@gmail.com](mailto:famalugani@gmail.com)** · **[LinkedIn](https://www.linkedin.com/in/franco-malugani-a0b816398/)** · **[GitHub](https://github.com/Sopinga)**

---

<div align="center">

**Franco Malugani** · Del código al circuito.

</div>
