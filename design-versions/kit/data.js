// Real Arc content. Load with <script src="../kit/data.js"></script>, then use window.ARC
window.ARC={
 "areaOrder": [
  "maths",
  "electronics",
  "signals",
  "circuits",
  "control",
  "machines",
  "measure",
  "power",
  "pe"
 ],
 "graph": {
  "schema": "arc.revision_graph.v1",
  "lanes": [
   {
    "id": "maths",
    "label": "Mathematics"
   },
   {
    "id": "electronics",
    "label": "Electronics"
   },
   {
    "id": "signals",
    "label": "Signals"
   },
   {
    "id": "circuits",
    "label": "Circuits"
   },
   {
    "id": "control",
    "label": "Control"
   },
   {
    "id": "machines",
    "label": "Machines"
   },
   {
    "id": "power",
    "label": "Power systems"
   },
   {
    "id": "measure",
    "label": "Measurements"
   },
   {
    "id": "pe",
    "label": "Power electronics"
   }
  ],
  "subjects": [
   {
    "id": "ece-101",
    "code": "ECE-101",
    "title": "Fundamentals of Electronics",
    "sem": 1
   },
   {
    "id": "mai-101",
    "code": "MAI-101",
    "title": "Mathematics-I",
    "sem": 1
   },
   {
    "id": "eec-102",
    "code": "EEC-102",
    "title": "Basic Electrical Science",
    "sem": 2
   },
   {
    "id": "eec-104",
    "code": "EEC-104",
    "title": "Signals and Systems",
    "sem": 2
   },
   {
    "id": "mai-102",
    "code": "MAI-102",
    "title": "Mathematics-II",
    "sem": 2
   },
   {
    "id": "eec-201",
    "code": "EEC-201",
    "title": "Network Theory",
    "sem": 3
   },
   {
    "id": "eec-202",
    "code": "EEC-202",
    "title": "Electrical & Electronic Measurements",
    "sem": 4
   },
   {
    "id": "eec-204",
    "code": "EEC-204",
    "title": "Control Systems",
    "sem": 4
   },
   {
    "id": "eec-206",
    "code": "EEC-206",
    "title": "Electrical Machines",
    "sem": 4
   },
   {
    "id": "eec-208",
    "code": "EEC-208",
    "title": "Power Systems-I",
    "sem": 4
   },
   {
    "id": "eec-301",
    "code": "EEC-301",
    "title": "Power Systems-II",
    "sem": 5
   },
   {
    "id": "eec-303",
    "code": "EEC-303",
    "title": "Power Electronics",
    "sem": 5
   }
  ],
  "concepts": [
   {
    "id": "matrices",
    "title": "Matrices and eigenvalues",
    "subject": "mai-101",
    "lane": "maths",
    "sem": 1,
    "idea": "A matrix packs a linear system into one object. Solving A x = b, finding rank, and finding eigenvalues are the three operations everything later leans on.",
    "remember": "A x = b has a unique solution when det A is not zero. Eigenvalues satisfy det(A - lambda I) = 0, and they are the natural modes of a linear system.",
    "watch": "Rank is about independent rows, not about size. A square matrix with a zero eigenvalue is singular.",
    "formulas": [
     {
      "label": "Linear system",
      "tex": "A\\mathbf{x}=\\mathbf{b}\\;\\Rightarrow\\;\\mathbf{x}=A^{-1}\\mathbf{b}\\quad(\\det A\\neq0)"
     },
     {
      "label": "Eigenvalues",
      "tex": "\\det(A-\\lambda I)=0"
     },
     {
      "label": "Eigenvector",
      "tex": "A\\mathbf{v}=\\lambda\\mathbf{v}"
     },
     {
      "label": "Determinant and trace",
      "tex": "\\det A=\\prod_i\\lambda_i,\\qquad \\operatorname{tr}A=\\sum_i\\lambda_i"
     },
     {
      "label": "Inverse of a 2 by 2",
      "tex": "A^{-1}=\\dfrac{1}{ad-bc}\\begin{pmatrix}d&-b\\\\-c&a\\end{pmatrix}"
     },
     {
      "label": "Cramer's rule",
      "tex": "x_i=\\dfrac{\\det A_i}{\\det A}"
     },
     {
      "label": "Diagonalisation",
      "tex": "A=P\\Lambda P^{-1},\\qquad A^k=P\\Lambda^kP^{-1}"
     },
     {
      "label": "Cayley-Hamilton",
      "tex": "p(\\lambda)=\\det(A-\\lambda I)\\ \\Rightarrow\\ p(A)=0"
     }
    ],
    "words": 76
   },
   {
    "id": "vector-calc",
    "title": "Vector calculus",
    "subject": "mai-101",
    "lane": "maths",
    "sem": 1,
    "idea": "Gradient, divergence and curl describe how a field changes in space. Line and surface integrals add up a field along a path or across a surface.",
    "remember": "Gradient points uphill, divergence measures outflow, curl measures swirl. Gauss and Stokes turn a surface integral into a volume or line integral.",
    "watch": "Divergence and curl are not interchangeable. Check the sign and the orientation before applying Stokes.",
    "formulas": [
     {
      "label": "Gradient",
      "tex": "\\nabla f=\\left(\\tfrac{\\partial f}{\\partial x},\\tfrac{\\partial f}{\\partial y},\\tfrac{\\partial f}{\\partial z}\\right)"
     },
     {
      "label": "Divergence theorem",
      "tex": "\\oint_S\\mathbf{F}\\cdot d\\mathbf{S}=\\int_V\\nabla\\cdot\\mathbf{F}\\,dV"
     },
     {
      "label": "Stokes' theorem",
      "tex": "\\oint_C\\mathbf{F}\\cdot d\\mathbf{l}=\\int_S(\\nabla\\times\\mathbf{F})\\cdot d\\mathbf{S}"
     },
     {
      "label": "Divergence (Cartesian)",
      "tex": "\\nabla\\cdot\\mathbf F=\\dfrac{\\partial F_x}{\\partial x}+\\dfrac{\\partial F_y}{\\partial y}+\\dfrac{\\partial F_z}{\\partial z}"
     },
     {
      "label": "Curl",
      "tex": "\\nabla\\times\\mathbf F=\\begin{vmatrix}\\hat x&\\hat y&\\hat z\\\\ \\partial_x&\\partial_y&\\partial_z\\\\ F_x&F_y&F_z\\end{vmatrix}"
     },
     {
      "label": "Laplacian",
      "tex": "\\nabla^2V=\\nabla\\cdot\\nabla V=\\dfrac{\\partial^2V}{\\partial x^2}+\\dfrac{\\partial^2V}{\\partial y^2}+\\dfrac{\\partial^2V}{\\partial z^2}"
     },
     {
      "label": "Identities",
      "tex": "\\nabla\\times(\\nabla V)=0,\\qquad \\nabla\\cdot(\\nabla\\times\\mathbf F)=0"
     },
     {
      "label": "Green's theorem",
      "tex": "\\oint_C(P\\,dx+Q\\,dy)=\\iint_S\\left(\\dfrac{\\partial Q}{\\partial x}-\\dfrac{\\partial P}{\\partial y}\\right)dA"
     }
    ],
    "words": 63
   },
   {
    "id": "diodes",
    "title": "Diode circuits",
    "subject": "ece-101",
    "lane": "electronics",
    "sem": 1,
    "idea": "A diode conducts one way. Rectifiers, clippers and clampers are all that one-way behaviour arranged around a source and a load.",
    "remember": "A silicon diode drops about 0.7 V when on. Treat it as open when reverse biased and as 0.7 V in series with a resistor when on.",
    "watch": "Decide the on or off state first, then solve. Guess wrong and the answer contradicts the assumption.",
    "formulas": [
     {
      "label": "Diode drop (on)",
      "tex": "V_D\\approx0.7\\ \\text{V}"
     },
     {
      "label": "Shockley equation",
      "tex": "I=I_s\\left(e^{V/(nV_T)}-1\\right)"
     },
     {
      "label": "Half-wave rectifier, average",
      "tex": "V_{dc}=\\dfrac{V_m}{\\pi}"
     },
     {
      "label": "Thermal voltage",
      "tex": "V_T=\\dfrac{kT}{q}\\approx 26\\ \\text{mV at }300\\ \\text{K}"
     },
     {
      "label": "Dynamic resistance",
      "tex": "r_d=\\dfrac{nV_T}{I_D}"
     },
     {
      "label": "Full-wave rectifier, average",
      "tex": "V_{dc}=\\dfrac{2V_m}{\\pi}"
     },
     {
      "label": "Capacitor filter ripple",
      "tex": "V_{r(pp)}\\approx\\dfrac{I_L}{fC}"
     },
     {
      "label": "Zener regulator",
      "tex": "I_Z=\\dfrac{V_{in}-V_Z}{R_s}-I_L"
     }
    ],
    "words": 65
   },
   {
    "id": "bjt-fet",
    "title": "BJT and FET amplifiers",
    "subject": "ece-101",
    "lane": "electronics",
    "sem": 1,
    "idea": "A small input signal steers a large current. Bias sets the operating point, and the small-signal model describes the wiggle around it.",
    "remember": "Bias first (DC), then analyse the signal (AC) around that point. Gain is set by transconductance times the load.",
    "watch": "A transistor biased into saturation or cut-off stops amplifying and clips.",
    "formulas": [
     {
      "label": "Current gain",
      "tex": "I_C=\\beta I_B,\\qquad I_E=(\\beta+1)I_B"
     },
     {
      "label": "Transconductance",
      "tex": "g_m=\\dfrac{I_C}{V_T}"
     },
     {
      "label": "Common-emitter gain",
      "tex": "A_v\\approx-g_mR_C"
     },
     {
      "label": "Alpha and beta",
      "tex": "\\alpha=\\dfrac{\\beta}{\\beta+1},\\qquad I_E=(\\beta+1)I_B"
     },
     {
      "label": "Input resistance",
      "tex": "r_\\pi=\\dfrac{\\beta}{g_m}"
     },
     {
      "label": "MOSFET saturation current",
      "tex": "I_D=\\dfrac12\\mu_nC_{ox}\\dfrac WL(V_{GS}-V_{th})^2"
     },
     {
      "label": "Saturation condition",
      "tex": "V_{DS}\\ge V_{GS}-V_{th}"
     },
     {
      "label": "Common-source gain",
      "tex": "A_v=-g_m\\,(r_o\\parallel R_D)"
     }
    ],
    "words": 52
   },
   {
    "id": "opamp",
    "title": "Op-amp circuits",
    "subject": "ece-101",
    "lane": "electronics",
    "sem": 1,
    "idea": "With negative feedback an ideal op-amp holds its two inputs at the same voltage and draws no input current. Gain then depends only on the feedback resistors.",
    "remember": "Inverting gain is minus Rf over Rin. Non-inverting gain is 1 plus Rf over Rin. Use the virtual short and zero input current.",
    "watch": "The virtual short only holds with negative feedback. With the loop open the output saturates.",
    "formulas": [
     {
      "label": "Inverting",
      "tex": "A_v=-\\dfrac{R_f}{R_{in}}"
     },
     {
      "label": "Non-inverting",
      "tex": "A_v=1+\\dfrac{R_f}{R_{in}}"
     },
     {
      "label": "Virtual short",
      "tex": "V_+=V_-,\\qquad I_{in}=0"
     },
     {
      "label": "Summing amplifier",
      "tex": "v_o=-R_f\\left(\\dfrac{v_1}{R_1}+\\dfrac{v_2}{R_2}\\right)"
     },
     {
      "label": "Difference amplifier",
      "tex": "v_o=\\dfrac{R_2}{R_1}(v_2-v_1)"
     },
     {
      "label": "Integrator",
      "tex": "v_o=-\\dfrac{1}{RC}\\int v_{in}\\,dt"
     },
     {
      "label": "Differentiator",
      "tex": "v_o=-RC\\,\\dfrac{dv_{in}}{dt}"
     },
     {
      "label": "Gain-bandwidth",
      "tex": "f_{-3\\,dB}=\\dfrac{GBW}{A_{cl}}"
     },
     {
      "label": "Slew-rate limit",
      "tex": "f_{max}=\\dfrac{SR}{2\\pi V_p}"
     }
    ],
    "words": 65
   },
   {
    "id": "boolean",
    "title": "Boolean algebra and K-maps",
    "subject": "ece-101",
    "lane": "electronics",
    "sem": 1,
    "idea": "Logic functions of true and false inputs can be simplified algebraically or on a Karnaugh map so fewer gates do the same job.",
    "remember": "Group ones in powers of two on the K-map, as large as possible, and wrap around the edges. NAND alone can build any gate.",
    "watch": "Do not group across a diagonal. Don't-care cells may be used or ignored, whichever helps.",
    "formulas": [
     {
      "label": "De Morgan",
      "tex": "\\overline{A\\cdot B}=\\bar A+\\bar B,\\qquad\\overline{A+B}=\\bar A\\cdot\\bar B"
     },
     {
      "label": "Absorption",
      "tex": "A+AB=A"
     },
     {
      "label": "Distributive",
      "tex": "A+BC=(A+B)(A+C)"
     },
     {
      "label": "Complement",
      "tex": "A+\\bar A=1,\\qquad A\\bar A=0"
     },
     {
      "label": "XOR",
      "tex": "A\\oplus B=A\\bar B+\\bar AB"
     },
     {
      "label": "Minterms",
      "tex": "n\\ \\text{variables}\\ \\Rightarrow\\ 2^n\\ \\text{minterms},\\qquad F=\\sum m(\\ldots)"
     },
     {
      "label": "NAND is universal",
      "tex": "\\overline{A\\cdot A}=\\bar A,\\qquad \\overline{\\overline{A\\cdot B}}=A\\cdot B"
     }
    ],
    "words": 62
   },
   {
    "id": "odes",
    "title": "Differential equations",
    "subject": "mai-102",
    "lane": "maths",
    "sem": 2,
    "idea": "A linear ODE with constant coefficients has a natural response, set by its characteristic roots, plus a forced response that follows the input.",
    "remember": "Solve the characteristic equation. Real roots give exponentials, complex roots give damped sinusoids. Add the particular solution for the forcing term.",
    "watch": "Initial conditions fix the constants only after the particular solution has been added.",
    "formulas": [
     {
      "label": "Characteristic equation",
      "tex": "a\\,r^2+b\\,r+c=0"
     },
     {
      "label": "Complete solution",
      "tex": "y=y_h+y_p"
     },
     {
      "label": "Distinct real roots",
      "tex": "y_h=C_1e^{r_1x}+C_2e^{r_2x}"
     },
     {
      "label": "First-order, general solution",
      "tex": "y(t)=y_\\infty+(y_0-y_\\infty)e^{-t/\\tau}"
     },
     {
      "label": "Integrating factor",
      "tex": "y^\\prime+a\\,y=f\\ \\Rightarrow\\ y=e^{-at}\\left(y_0+\\int_0^te^{a\\tau}f(\\tau)\\,d\\tau\\right)"
     },
     {
      "label": "Repeated roots",
      "tex": "y=(C_1+C_2t)\\,e^{st}"
     },
     {
      "label": "Complex roots",
      "tex": "s=\\sigma\\pm j\\omega\\ \\Rightarrow\\ y=e^{\\sigma t}(C_1\\cos\\omega t+C_2\\sin\\omega t)"
     }
    ],
    "words": 57
   },
   {
    "id": "lti",
    "title": "LTI systems and convolution",
    "subject": "eec-104",
    "lane": "signals",
    "sem": 2,
    "idea": "A linear time-invariant system is completely described by its impulse response. The output is the input convolved with it.",
    "remember": "y(t) = x(t) * h(t). Convolution in time becomes multiplication in the transform domain.",
    "watch": "Convolution flips and slides one signal. Flipping the wrong one gives a time-reversed answer.",
    "formulas": [
     {
      "label": "Convolution",
      "tex": "y(t)=\\int_{-\\infty}^{\\infty}x(\\tau)\\,h(t-\\tau)\\,d\\tau"
     },
     {
      "label": "In the s domain",
      "tex": "Y(s)=H(s)\\,X(s)"
     },
     {
      "label": "Discrete convolution",
      "tex": "y[n]=\\sum_{k}x[k]\\,h[n-k]"
     },
     {
      "label": "Causal",
      "tex": "h(t)=0\\ \\text{for}\\ t<0"
     },
     {
      "label": "BIBO stable",
      "tex": "\\int_{-\\infty}^{\\infty}|h(t)|\\,dt<\\infty"
     },
     {
      "label": "Frequency response",
      "tex": "H(j\\omega)=\\int h(t)\\,e^{-j\\omega t}\\,dt"
     },
     {
      "label": "Eigenfunction",
      "tex": "x(t)=e^{st}\\ \\Rightarrow\\ y(t)=H(s)\\,e^{st}"
     }
    ],
    "words": 47
   },
   {
    "id": "laplace",
    "title": "Laplace transform",
    "subject": "eec-104",
    "lane": "signals",
    "sem": 2,
    "idea": "The Laplace transform turns a differential equation in time into an algebraic equation in s, and carries initial conditions along with it.",
    "remember": "Derivative becomes s X(s) minus x(0). Poles of X(s) decide the shape of x(t). Final value theorem gives the steady state if the poles are stable.",
    "watch": "Use the final value theorem only when all poles are in the left half plane. The transform is one-sided, so initial conditions at 0 minus matter.",
    "formulas": [
     {
      "label": "Definition",
      "tex": "X(s)=\\int_{0^-}^{\\infty}x(t)\\,e^{-st}\\,dt"
     },
     {
      "label": "Derivative",
      "tex": "\\mathcal{L}\\{x'(t)\\}=sX(s)-x(0^-)"
     },
     {
      "label": "Final value",
      "tex": "\\lim_{t\\to\\infty}x(t)=\\lim_{s\\to0}sX(s)"
     },
     {
      "label": "Initial value",
      "tex": "x(0^+)=\\lim_{s\\to\\infty}sX(s)"
     },
     {
      "label": "Exponential",
      "tex": "\\mathcal{L}\\{e^{-at}u(t)\\}=\\dfrac{1}{s+a}"
     },
     {
      "label": "Unit step",
      "tex": "\\mathcal L\\{u(t)\\}=\\dfrac1s"
     },
     {
      "label": "Impulse",
      "tex": "\\mathcal L\\{\\delta(t)\\}=1"
     },
     {
      "label": "Ramp and powers",
      "tex": "\\mathcal L\\{t\\}=\\dfrac1{s^2},\\qquad \\mathcal L\\{t^n\\}=\\dfrac{n!}{s^{n+1}}"
     },
     {
      "label": "Sine",
      "tex": "\\mathcal L\\{\\sin\\omega t\\}=\\dfrac{\\omega}{s^2+\\omega^2}"
     },
     {
      "label": "Cosine",
      "tex": "\\mathcal L\\{\\cos\\omega t\\}=\\dfrac{s}{s^2+\\omega^2}"
     },
     {
      "label": "Damped sine",
      "tex": "\\mathcal L\\{e^{-at}\\sin\\omega t\\}=\\dfrac{\\omega}{(s+a)^2+\\omega^2}"
     },
     {
      "label": "Damped cosine",
      "tex": "\\mathcal L\\{e^{-at}\\cos\\omega t\\}=\\dfrac{s+a}{(s+a)^2+\\omega^2}"
     },
     {
      "label": "t times exponential",
      "tex": "\\mathcal L\\{t\\,e^{-at}\\}=\\dfrac1{(s+a)^2}"
     },
     {
      "label": "Hyperbolic",
      "tex": "\\mathcal L\\{\\sinh at\\}=\\dfrac{a}{s^2-a^2},\\qquad \\mathcal L\\{\\cosh at\\}=\\dfrac{s}{s^2-a^2}"
     },
     {
      "label": "Frequency shift",
      "tex": "\\mathcal L\\{e^{-at}x(t)\\}=X(s+a)"
     },
     {
      "label": "Time shift",
      "tex": "\\mathcal L\\{x(t-T)u(t-T)\\}=e^{-sT}X(s)"
     },
     {
      "label": "Second derivative",
      "tex": "\\mathcal L\\{x^{\\prime\\prime}\\}=s^2X(s)-s\\,x(0)-x^{\\prime}(0)"
     },
     {
      "label": "Integral",
      "tex": "\\mathcal L\\left\\{\\int_0^tx(\\tau)\\,d\\tau\\right\\}=\\dfrac{X(s)}{s}"
     },
     {
      "label": "Convolution",
      "tex": "\\mathcal L\\{x*h\\}=X(s)\\,H(s)"
     },
     {
      "label": "Partial fractions, simple pole",
      "tex": "F(s)=\\dfrac{A}{s-p_1}+\\dfrac{B}{s-p_2},\\qquad A=\\left.(s-p_1)F(s)\\right|_{s=p_1}"
     }
    ],
    "words": 74
   },
   {
    "id": "fourier-series",
    "title": "Fourier series",
    "subject": "eec-104",
    "lane": "signals",
    "sem": 2,
    "idea": "Any periodic signal is a sum of harmonics of its fundamental frequency. The coefficients tell you how much of each harmonic is present.",
    "remember": "Even signals have only cosine terms, odd signals only sine terms. Half-wave symmetry kills the even harmonics.",
    "watch": "Convergence at a jump is to the midpoint of the jump, and the overshoot (Gibbs) never vanishes.",
    "formulas": [
     {
      "label": "Series",
      "tex": "x(t)=a_0+\\sum_{n=1}^{\\infty}\\left(a_n\\cos n\\omega_0t+b_n\\sin n\\omega_0t\\right)"
     },
     {
      "label": "Coefficient",
      "tex": "a_n=\\dfrac{2}{T}\\int_T x(t)\\cos n\\omega_0t\\,dt"
     },
     {
      "label": "Parseval",
      "tex": "\\dfrac1T\\int_T|x(t)|^2dt=\\sum_n|c_n|^2"
     },
     {
      "label": "Sine coefficient",
      "tex": "b_n=\\dfrac{2}{T}\\int_T x(t)\\sin n\\omega_0t\\,dt"
     },
     {
      "label": "Average value",
      "tex": "a_0=\\dfrac1T\\int_Tx(t)\\,dt"
     },
     {
      "label": "Fundamental",
      "tex": "\\omega_0=\\dfrac{2\\pi}{T}"
     },
     {
      "label": "Exponential form",
      "tex": "x(t)=\\sum_{n=-\\infty}^{\\infty}c_ne^{jn\\omega_0t},\\qquad c_n=\\dfrac1T\\int_Tx(t)e^{-jn\\omega_0t}dt"
     },
     {
      "label": "Link between the forms",
      "tex": "c_n=\\dfrac{a_n-jb_n}{2},\\qquad |c_n|=\\dfrac12\\sqrt{a_n^2+b_n^2}"
     },
     {
      "label": "Square wave of amplitude A",
      "tex": "x(t)=\\dfrac{4A}{\\pi}\\sum_{n=1,3,5,\\ldots}\\dfrac{\\sin n\\omega_0t}{n}"
     },
     {
      "label": "Power in harmonics",
      "tex": "P=a_0^2+\\dfrac12\\sum_{n\\ge1}\\left(a_n^2+b_n^2\\right)"
     }
    ],
    "words": 57
   },
   {
    "id": "fourier-transform",
    "title": "Fourier transform",
    "subject": "eec-104",
    "lane": "signals",
    "sem": 2,
    "idea": "The Fourier transform extends the series to non-periodic signals and shows which frequencies a signal contains.",
    "remember": "It is the Laplace transform evaluated at s = j omega. A narrow pulse in time is wide in frequency.",
    "watch": "The transform of a signal exists only if the signal is absolutely integrable, or you accept impulses in the spectrum.",
    "formulas": [
     {
      "label": "Transform",
      "tex": "X(\\omega)=\\int_{-\\infty}^{\\infty}x(t)\\,e^{-j\\omega t}\\,dt"
     },
     {
      "label": "Inverse",
      "tex": "x(t)=\\dfrac{1}{2\\pi}\\int_{-\\infty}^{\\infty}X(\\omega)\\,e^{j\\omega t}\\,d\\omega"
     },
     {
      "label": "Convolution",
      "tex": "x(t)*h(t)\\;\\leftrightarrow\\;X(\\omega)H(\\omega)"
     },
     {
      "label": "Rectangular pulse",
      "tex": "x(t)=\\begin{cases}1&|t|<\\tau/2\\\\0&\\text{otherwise}\\end{cases}\\ \\Rightarrow\\ X(\\omega)=\\tau\\,\\dfrac{\\sin(\\omega\\tau/2)}{\\omega\\tau/2}"
     },
     {
      "label": "Impulse",
      "tex": "\\delta(t)\\leftrightarrow1,\\qquad 1\\leftrightarrow2\\pi\\,\\delta(\\omega)"
     },
     {
      "label": "One-sided exponential",
      "tex": "e^{-at}u(t)\\leftrightarrow\\dfrac1{a+j\\omega}"
     },
     {
      "label": "Time shift",
      "tex": "x(t-t_0)\\leftrightarrow e^{-j\\omega t_0}X(\\omega)"
     },
     {
      "label": "Modulation",
      "tex": "x(t)\\,e^{j\\omega_0t}\\leftrightarrow X(\\omega-\\omega_0)"
     },
     {
      "label": "Differentiation",
      "tex": "\\dfrac{dx}{dt}\\leftrightarrow j\\omega\\,X(\\omega)"
     },
     {
      "label": "Scaling",
      "tex": "x(at)\\leftrightarrow\\dfrac1{|a|}X\\!\\left(\\dfrac\\omega a\\right)"
     },
     {
      "label": "Parseval",
      "tex": "\\int|x(t)|^2dt=\\dfrac1{2\\pi}\\int|X(\\omega)|^2d\\omega"
     },
     {
      "label": "Product in time",
      "tex": "x(t)\\,y(t)\\leftrightarrow\\dfrac1{2\\pi}\\,X(\\omega)*Y(\\omega)"
     }
    ],
    "words": 56
   },
   {
    "id": "kvl",
    "title": "Circuit laws and mesh analysis",
    "subject": "eec-102",
    "lane": "circuits",
    "sem": 2,
    "idea": "Kirchhoff's current law and voltage law, applied systematically as node or mesh equations, solve any linear resistive circuit.",
    "remember": "Currents into a node sum to zero. Voltages around a loop sum to zero. Pick nodes when there are fewer nodes than meshes.",
    "watch": "Keep the sign convention fixed for the whole problem. Dependent sources add an extra equation.",
    "formulas": [
     {
      "label": "KCL",
      "tex": "\\sum I_{in}=\\sum I_{out}"
     },
     {
      "label": "KVL",
      "tex": "\\sum_{\\text{loop}}V=0"
     },
     {
      "label": "Voltage divider",
      "tex": "V_1=V\\,\\dfrac{R_1}{R_1+R_2}"
     },
     {
      "label": "Current divider",
      "tex": "I_1=I\\,\\dfrac{R_2}{R_1+R_2}"
     },
     {
      "label": "Series and parallel",
      "tex": "R_s=\\sum_iR_i,\\qquad \\dfrac1{R_p}=\\sum_i\\dfrac1{R_i}"
     },
     {
      "label": "Power",
      "tex": "P=VI=I^2R=\\dfrac{V^2}{R}"
     },
     {
      "label": "Node-voltage method",
      "tex": "\\mathbf G\\,\\mathbf v=\\mathbf i_s"
     },
     {
      "label": "Mesh-current method",
      "tex": "\\mathbf R\\,\\mathbf i=\\mathbf v_s"
     },
     {
      "label": "Delta to star",
      "tex": "R_a=\\dfrac{R_{ab}R_{ca}}{R_{ab}+R_{bc}+R_{ca}}"
     }
    ],
    "words": 56
   },
   {
    "id": "phasors",
    "title": "Phasors and AC steady state",
    "subject": "eec-102",
    "lane": "circuits",
    "sem": 2,
    "idea": "A sinusoid at a known frequency is captured by its magnitude and phase. With phasors a resistor, inductor and capacitor become complex impedances and Ohm's law works again.",
    "remember": "Z = R, j omega L, 1 over j omega C. Real power is V I cos(phi). Power factor is cos(phi).",
    "watch": "Use RMS or peak consistently. Phasors only work at one frequency at a time.",
    "formulas": [
     {
      "label": "Impedances",
      "tex": "Z_R=R,\\quad Z_L=j\\omega L,\\quad Z_C=\\dfrac{1}{j\\omega C}"
     },
     {
      "label": "Complex power",
      "tex": "S=VI^*=P+jQ"
     },
     {
      "label": "Real power",
      "tex": "P=V_{rms}I_{rms}\\cos\\varphi"
     },
     {
      "label": "Phasor of a sinusoid",
      "tex": "v(t)=V_m\\cos(\\omega t+\\phi)\\ \\leftrightarrow\\ \\mathbf V=V_m\\angle\\phi"
     },
     {
      "label": "Reactances",
      "tex": "X_L=\\omega L,\\qquad X_C=\\dfrac1{\\omega C}"
     },
     {
      "label": "RMS value",
      "tex": "V_{rms}=\\dfrac{V_m}{\\sqrt2}"
     },
     {
      "label": "Apparent power and power factor",
      "tex": "S=V_{rms}I_{rms},\\qquad S^2=P^2+Q^2,\\qquad \\text{pf}=\\cos\\phi=\\dfrac PS"
     },
     {
      "label": "Reactive power",
      "tex": "Q=V_{rms}I_{rms}\\sin\\phi"
     },
     {
      "label": "Series resonance",
      "tex": "\\omega_0=\\dfrac1{\\sqrt{LC}},\\qquad Q_0=\\dfrac{\\omega_0L}{R}"
     },
     {
      "label": "Power-factor correction",
      "tex": "Q_C=P(\\tan\\phi_1-\\tan\\phi_2),\\qquad C=\\dfrac{Q_C}{\\omega V^2}"
     }
    ],
    "words": 63
   },
   {
    "id": "magnetic-circuits",
    "title": "Magnetic circuits",
    "subject": "eec-102",
    "lane": "circuits",
    "sem": 2,
    "idea": "Flux in a magnetic core follows rules like current in a resistive circuit. Magnetomotive force drives flux through reluctance.",
    "remember": "mmf = N I, and flux = mmf over reluctance. Flux linkage is N times flux, and inductance is flux linkage over current.",
    "watch": "Saturation makes the core nonlinear. The linear formulas hold only below the knee.",
    "formulas": [
     {
      "label": "Ohm's law for magnetics",
      "tex": "\\mathcal{F}=NI=\\phi\\,\\mathcal{R}"
     },
     {
      "label": "Reluctance",
      "tex": "\\mathcal{R}=\\dfrac{l}{\\mu A}"
     },
     {
      "label": "Inductance",
      "tex": "L=\\dfrac{N^2}{\\mathcal{R}},\\qquad\\lambda=N\\phi"
     },
     {
      "label": "Reluctance relation",
      "tex": "\\phi=\\dfrac{\\mathcal F}{\\mathcal R},\\qquad \\mathcal F=NI"
     },
     {
      "label": "Flux linkage",
      "tex": "\\lambda=N\\phi=L\\,i"
     },
     {
      "label": "Flux density",
      "tex": "B=\\dfrac{\\phi}{A}=\\mu H"
     },
     {
      "label": "Faraday's law",
      "tex": "e=-N\\dfrac{d\\phi}{dt}"
     },
     {
      "label": "Core with an air gap",
      "tex": "\\mathcal R_{total}=\\dfrac{l_c}{\\mu A}+\\dfrac{l_g}{\\mu_0A}"
     },
     {
      "label": "Stored energy",
      "tex": "W=\\tfrac12Li^2"
     }
    ],
    "words": 55
   },
   {
    "id": "theorems",
    "title": "Network theorems",
    "subject": "eec-201",
    "lane": "circuits",
    "sem": 3,
    "idea": "Thevenin and Norton replace any linear network by one source and one impedance. Superposition and maximum power transfer follow from linearity.",
    "remember": "Thevenin is the open-circuit voltage in series with the impedance seen with sources off. Maximum power is delivered when the load equals the source impedance.",
    "watch": "Turn off voltage sources by shorting them and current sources by opening them. Superposition does not apply to power.",
    "formulas": [
     {
      "label": "Thevenin",
      "tex": "V_{th}=V_{oc},\\qquad Z_{th}=\\dfrac{V_{oc}}{I_{sc}}"
     },
     {
      "label": "Maximum power (resistive)",
      "tex": "P_{max}=\\dfrac{V_{th}^2}{4R_{th}}"
     },
     {
      "label": "Norton equivalent",
      "tex": "I_N=\\dfrac{V_{th}}{R_{th}},\\qquad R_N=R_{th}"
     },
     {
      "label": "Superposition",
      "tex": "v=\\sum_kv_k\\quad(\\text{one source on, the rest off})"
     },
     {
      "label": "Millman's theorem",
      "tex": "V=\\dfrac{\\sum_kV_k/R_k}{\\sum_k1/R_k}"
     },
     {
      "label": "Maximum power (AC)",
      "tex": "Z_L=Z_{th}^{*}"
     }
    ],
    "words": 65
   },
   {
    "id": "rlc",
    "title": "RLC transients",
    "subject": "eec-201",
    "lane": "circuits",
    "sem": 3,
    "idea": "When a switch changes, an RLC circuit moves from the old steady state to the new one. How it moves is set by the roots of its characteristic equation.",
    "remember": "Inductor current and capacitor voltage cannot jump. Overdamped, critically damped and underdamped depend on the sign of the discriminant.",
    "watch": "Find the initial conditions just after switching from the continuity rule, not from the new circuit.",
    "formulas": [
     {
      "label": "Series RLC characteristic equation",
      "tex": "s^2+\\dfrac{R}{L}s+\\dfrac{1}{LC}=0"
     },
     {
      "label": "Damping terms",
      "tex": "\\alpha=\\dfrac{R}{2L},\\qquad\\omega_0=\\dfrac{1}{\\sqrt{LC}}"
     },
     {
      "label": "Roots",
      "tex": "s=-\\alpha\\pm\\sqrt{\\alpha^2-\\omega_0^2}"
     },
     {
      "label": "Natural frequency and damping",
      "tex": "\\omega_0=\\dfrac1{\\sqrt{LC}},\\qquad \\zeta=\\dfrac R2\\sqrt{\\dfrac CL}"
     },
     {
      "label": "Underdamped response",
      "tex": "i(t)=Ae^{-\\alpha t}\\cos(\\omega_dt+\\theta),\\qquad \\omega_d=\\sqrt{\\omega_0^2-\\alpha^2}"
     },
     {
      "label": "RC charging",
      "tex": "v_C(t)=V_s\\left(1-e^{-t/RC}\\right)"
     },
     {
      "label": "RL current rise",
      "tex": "i(t)=\\dfrac VR\\left(1-e^{-Rt/L}\\right)"
     },
     {
      "label": "Time constants",
      "tex": "\\tau_{RC}=RC,\\qquad \\tau_{RL}=\\dfrac LR"
     },
     {
      "label": "Continuity at the switch",
      "tex": "v_C(0^+)=v_C(0^-),\\qquad i_L(0^+)=i_L(0^-)"
     }
    ],
    "words": 64
   },
   {
    "id": "netfn",
    "title": "Network functions",
    "subject": "eec-201",
    "lane": "circuits",
    "sem": 3,
    "idea": "A network function is the ratio of an output to an input in the s domain. Its poles and zeros describe the circuit completely.",
    "remember": "Driving-point functions relate voltage and current at one port. Transfer functions relate two ports. Poles set stability and the natural response.",
    "watch": "Poles of a passive network cannot be in the right half plane. A zero cancelling a pole hides a mode, it does not remove it.",
    "formulas": [
     {
      "label": "Pole-zero form",
      "tex": "H(s)=K\\dfrac{\\prod(s-z_i)}{\\prod(s-p_i)}"
     },
     {
      "label": "Driving-point impedance",
      "tex": "Z(s)=\\dfrac{V(s)}{I(s)}"
     },
     {
      "label": "Definition",
      "tex": "H(s)=\\dfrac{Y(s)}{X(s)}"
     },
     {
      "label": "Stability",
      "tex": "\\operatorname{Re}(p_i)<0\\ \\text{for every pole}"
     },
     {
      "label": "Magnitude from pole-zero",
      "tex": "|H(j\\omega)|=K\\dfrac{\\prod|j\\omega-z_i|}{\\prod|j\\omega-p_i|}"
     },
     {
      "label": "RC low-pass",
      "tex": "H(s)=\\dfrac1{1+sRC},\\qquad \\omega_c=\\dfrac1{RC}"
     },
     {
      "label": "Positive-real impedance",
      "tex": "\\operatorname{Re}\\,Z(j\\omega)\\ge0"
     }
    ],
    "words": 70
   },
   {
    "id": "twoport",
    "title": "Two-port networks",
    "subject": "eec-201",
    "lane": "circuits",
    "sem": 3,
    "idea": "A two-port hides everything inside a box and keeps only the relation between the voltage and current at each port.",
    "remember": "Z, Y, hybrid and ABCD describe the same network. ABCD parameters multiply when two-ports are cascaded.",
    "watch": "Series and parallel connections of two-ports need the port condition to hold or the parameters do not simply add.",
    "formulas": [
     {
      "label": "ABCD parameters",
      "tex": "\\begin{bmatrix}V_1\\\\I_1\\end{bmatrix}=\\begin{bmatrix}A&B\\\\C&D\\end{bmatrix}\\begin{bmatrix}V_2\\\\-I_2\\end{bmatrix}"
     },
     {
      "label": "Cascade",
      "tex": "T=T_1T_2"
     },
     {
      "label": "Z parameters",
      "tex": "V_1=Z_{11}I_1+Z_{12}I_2,\\qquad V_2=Z_{21}I_1+Z_{22}I_2"
     },
     {
      "label": "Y parameters",
      "tex": "I_1=Y_{11}V_1+Y_{12}V_2,\\qquad I_2=Y_{21}V_1+Y_{22}V_2"
     },
     {
      "label": "Z and Y are inverses",
      "tex": "\\mathbf Z=\\mathbf Y^{-1}"
     },
     {
      "label": "Reciprocity",
      "tex": "Z_{12}=Z_{21},\\qquad AD-BC=1"
     },
     {
      "label": "Input impedance",
      "tex": "Z_{in}=\\dfrac{AZ_L+B}{CZ_L+D}"
     }
    ],
    "words": 55
   },
   {
    "id": "three-phase",
    "title": "Three-phase systems",
    "subject": "eec-201",
    "lane": "circuits",
    "sem": 3,
    "idea": "Three voltages 120 degrees apart deliver constant total power. A balanced system can be solved one phase at a time.",
    "remember": "Star has line voltage root 3 times phase voltage. Delta has line current root 3 times phase current. Total power is root 3 V_L I_L cos(phi).",
    "watch": "Unbalanced loads break the one-phase shortcut. Neutral current is then not zero.",
    "formulas": [
     {
      "label": "Total power",
      "tex": "P=\\sqrt3\\,V_LI_L\\cos\\varphi"
     },
     {
      "label": "Star connection",
      "tex": "V_L=\\sqrt3\\,V_{ph},\\qquad I_L=I_{ph}"
     },
     {
      "label": "Delta connection",
      "tex": "V_L=V_{ph},\\qquad I_L=\\sqrt3\\,I_{ph}"
     },
     {
      "label": "Power from line values",
      "tex": "S=\\sqrt3\\,V_LI_L,\\qquad P=\\sqrt3\\,V_LI_L\\cos\\phi"
     },
     {
      "label": "Delta to star",
      "tex": "Z_Y=\\dfrac{Z_\\Delta}{3}"
     },
     {
      "label": "Two-wattmeter method",
      "tex": "P=W_1+W_2,\\qquad \\tan\\phi=\\sqrt3\\,\\dfrac{W_1-W_2}{W_1+W_2}"
     }
    ],
    "words": 58
   },
   {
    "id": "symcomp",
    "title": "Symmetrical components",
    "subject": "eec-201",
    "lane": "circuits",
    "sem": 3,
    "idea": "Any unbalanced three-phase set can be split into positive, negative and zero sequence sets, each balanced. Each is solved on its own.",
    "remember": "V_a = V0 + V1 + V2, with the operator a = 1 angle 120. Positive sequence rotates forward, negative backward, zero is in phase.",
    "watch": "Zero sequence needs a return path, so connection types matter. A delta winding blocks zero-sequence current.",
    "formulas": [
     {
      "label": "Operator",
      "tex": "a=e^{j120^\\circ}"
     },
     {
      "label": "Synthesis",
      "tex": "V_a=V_0+V_1+V_2"
     },
     {
      "label": "Analysis",
      "tex": "V_1=\\tfrac13(V_a+aV_b+a^2V_c),\\quad V_2=\\tfrac13(V_a+a^2V_b+aV_c)"
     },
     {
      "label": "Zero sequence",
      "tex": "V_0=\\tfrac13(V_a+V_b+V_c)"
     },
     {
      "label": "Operator identity",
      "tex": "a=1\\angle120^\\circ,\\qquad 1+a+a^2=0"
     },
     {
      "label": "Positive sequence",
      "tex": "I_{a1}=\\tfrac13\\left(I_a+aI_b+a^2I_c\\right)"
     },
     {
      "label": "Negative sequence",
      "tex": "I_{a2}=\\tfrac13\\left(I_a+a^2I_b+aI_c\\right)"
     },
     {
      "label": "Neutral current",
      "tex": "I_n=3I_{a0}"
     },
     {
      "label": "Complex power",
      "tex": "S=3\\left(V_{a0}I_{a0}^{*}+V_{a1}I_{a1}^{*}+V_{a2}I_{a2}^{*}\\right)"
     }
    ],
    "words": 63
   },
   {
    "id": "coupled",
    "title": "Coupled circuits",
    "subject": "eec-201",
    "lane": "circuits",
    "sem": 3,
    "idea": "When flux from one coil links another, the coils influence each other. The mutual inductance M captures the link.",
    "remember": "v1 = L1 di1/dt + M di2/dt. The dot convention gives the sign of the M term. Coupling k = M over root(L1 L2) is at most 1.",
    "watch": "Get the dot sign wrong and a transformer analysis comes out with the wrong polarity.",
    "formulas": [
     {
      "label": "Coupled coils",
      "tex": "v_1=L_1\\dfrac{di_1}{dt}\\pm M\\dfrac{di_2}{dt}"
     },
     {
      "label": "Coupling coefficient",
      "tex": "k=\\dfrac{M}{\\sqrt{L_1L_2}}\\le1"
     },
     {
      "label": "Series connection",
      "tex": "L_{eq}=L_1+L_2\\pm2M"
     },
     {
      "label": "Ideal transformer",
      "tex": "\\dfrac{V_1}{V_2}=\\dfrac{N_1}{N_2}=\\dfrac{I_2}{I_1}"
     },
     {
      "label": "Reflected impedance",
      "tex": "Z_{in}=Z_1+\\dfrac{\\omega^2M^2}{Z_2+Z_L}"
     }
    ],
    "words": 62
   },
   {
    "id": "modelling",
    "title": "System modelling",
    "subject": "eec-204",
    "lane": "control",
    "sem": 4,
    "idea": "Before analysing a system you write down its physics as differential equations. Electrical, mechanical and thermal systems have analogous models.",
    "remember": "Voltage maps to force, current to velocity in the force-voltage analogy. Linearise around an operating point to get a linear model.",
    "watch": "Linear models are valid only near the operating point they were derived at.",
    "formulas": [
     {
      "label": "Mass-spring-damper",
      "tex": "m\\ddot x+b\\dot x+kx=f(t)"
     },
     {
      "label": "Series RLC (charge)",
      "tex": "L\\ddot q+R\\dot q+\\dfrac{q}{C}=v(t)"
     },
     {
      "label": "Linearisation",
      "tex": "\\Delta y\\approx\\left.\\dfrac{df}{dx}\\right|_{x_0}\\Delta x"
     },
     {
      "label": "DC motor, electrical side",
      "tex": "L\\dfrac{di}{dt}+Ri=v-K_b\\,\\omega"
     },
     {
      "label": "DC motor, mechanical side",
      "tex": "J\\dot\\omega+B\\omega=K_t\\,i"
     },
     {
      "label": "Thermal model",
      "tex": "C_{th}\\dfrac{d\\theta}{dt}=P-\\dfrac{\\theta}{R_{th}}"
     },
     {
      "label": "Mechanical-electrical analogy",
      "tex": "m\\leftrightarrow L,\\qquad b\\leftrightarrow R,\\qquad k\\leftrightarrow\\dfrac1C"
     },
     {
      "label": "State-space form",
      "tex": "\\dot{\\mathbf x}=A\\mathbf x+Bu,\\qquad y=C\\mathbf x+Du"
     },
     {
      "label": "From state space to transfer function",
      "tex": "G(s)=C(sI-A)^{-1}B+D"
     }
    ],
    "words": 54
   },
   {
    "id": "tf",
    "title": "Transfer function and block diagrams",
    "subject": "eec-204",
    "lane": "control",
    "sem": 4,
    "idea": "The transfer function is output over input in the s domain with zero initial conditions. Block diagrams combine them with series, parallel and feedback rules.",
    "remember": "Closed loop is G over 1 plus G H for negative feedback. Mason's gain formula handles signal flow graphs.",
    "watch": "Negative feedback has a plus in the denominator. Forgetting the sign flips the stability answer.",
    "formulas": [
     {
      "label": "Definition",
      "tex": "G(s)=\\dfrac{Y(s)}{U(s)}\\quad(\\text{zero initial conditions})"
     },
     {
      "label": "Negative feedback",
      "tex": "\\dfrac{C(s)}{R(s)}=\\dfrac{G(s)}{1+G(s)H(s)}"
     },
     {
      "label": "Mason's gain",
      "tex": "T=\\dfrac{\\sum_kP_k\\Delta_k}{\\Delta}"
     },
     {
      "label": "Characteristic equation",
      "tex": "1+G(s)H(s)=0"
     },
     {
      "label": "Pole-zero form",
      "tex": "G(s)=K\\dfrac{\\prod(s-z_i)}{\\prod(s-p_i)}"
     },
     {
      "label": "Cascade and parallel blocks",
      "tex": "G=G_1G_2\\ \\ (\\text{cascade}),\\qquad G=G_1+G_2\\ \\ (\\text{parallel})"
     },
     {
      "label": "Error signal",
      "tex": "E(s)=R(s)-H(s)C(s)"
     },
     {
      "label": "Sensitivity",
      "tex": "S=\\dfrac{1}{1+G(s)H(s)}"
     }
    ],
    "words": 59
   },
   {
    "id": "time-resp",
    "title": "Time response and steady-state error",
    "subject": "eec-204",
    "lane": "control",
    "sem": 4,
    "idea": "The transient shows how fast and how smoothly the output settles. The steady-state error shows how close it ends up.",
    "remember": "For second order, damping ratio and natural frequency set overshoot and settling time. Type number and input type give the steady-state error.",
    "watch": "A higher type removes steady-state error but makes stabilising harder.",
    "formulas": [
     {
      "label": "Standard second order",
      "tex": "\\dfrac{\\omega_n^2}{s^2+2\\zeta\\omega_ns+\\omega_n^2}"
     },
     {
      "label": "Peak overshoot",
      "tex": "M_p=e^{-\\pi\\zeta/\\sqrt{1-\\zeta^2}}"
     },
     {
      "label": "Settling time (2 percent)",
      "tex": "t_s\\approx\\dfrac{4}{\\zeta\\omega_n}"
     },
     {
      "label": "Peak time",
      "tex": "t_p=\\dfrac{\\pi}{\\omega_n\\sqrt{1-\\zeta^2}}"
     },
     {
      "label": "Steady-state error, step input",
      "tex": "e_{ss}=\\dfrac{1}{1+K_p},\\quad K_p=\\lim_{s\\to0}G(s)"
     },
     {
      "label": "Pole locations",
      "tex": "s=-\\zeta\\omega_n\\pm j\\omega_n\\sqrt{1-\\zeta^2}"
     },
     {
      "label": "Damping from overshoot",
      "tex": "\\zeta=\\dfrac{-\\ln M_p}{\\sqrt{\\pi^2+\\ln^2M_p}}"
     },
     {
      "label": "Settling time (5 percent)",
      "tex": "t_s\\approx\\dfrac{3}{\\zeta\\omega_n}"
     },
     {
      "label": "First-order step",
      "tex": "c(t)=1-e^{-t/\\tau},\\qquad t_s\\approx4\\tau"
     },
     {
      "label": "Error constants",
      "tex": "K_p=\\lim_{s\\to0}G,\\quad K_v=\\lim_{s\\to0}sG,\\quad K_a=\\lim_{s\\to0}s^2G"
     },
     {
      "label": "Steady-state error",
      "tex": "e_{ss}=\\dfrac1{1+K_p}\\ (\\text{step}),\\quad \\dfrac1{K_v}\\ (\\text{ramp}),\\quad \\dfrac1{K_a}\\ (\\text{parabola})"
     }
    ],
    "words": 52
   },
   {
    "id": "routh",
    "title": "Routh stability",
    "subject": "eec-204",
    "lane": "control",
    "sem": 4,
    "idea": "A system is stable only if all closed-loop poles are in the left half plane. The Routh array checks this without solving for the roots.",
    "remember": "Build the array. The number of sign changes in the first column equals the number of right-half-plane poles.",
    "watch": "A zero in the first column needs the epsilon trick. A whole zero row means roots symmetric about the origin.",
    "formulas": [
     {
      "label": "Characteristic equation",
      "tex": "a_ns^n+a_{n-1}s^{n-1}+\\dots+a_0=0"
     },
     {
      "label": "Third row entry",
      "tex": "b_1=\\dfrac{a_{n-1}a_{n-2}-a_na_{n-3}}{a_{n-1}}"
     },
     {
      "label": "Necessary condition",
      "tex": "\\text{every coefficient of the characteristic polynomial must be positive}"
     },
     {
      "label": "Reading the array",
      "tex": "\\text{sign changes in the first column}=\\text{number of right-half-plane poles}"
     },
     {
      "label": "Second order",
      "tex": "a_2s^2+a_1s+a_0\\ \\text{stable}\\iff a_2,a_1,a_0>0"
     },
     {
      "label": "Third order",
      "tex": "a_3s^3+a_2s^2+a_1s+a_0\\ \\text{stable}\\iff a_2a_1>a_3a_0"
     },
     {
      "label": "Row of zeros",
      "tex": "A(s)=0\\ \\text{(auxiliary polynomial)}\\ \\Rightarrow\\ \\text{roots on the imaginary axis}"
     }
    ],
    "words": 63
   },
   {
    "id": "root-locus",
    "title": "Root locus",
    "subject": "eec-204",
    "lane": "control",
    "sem": 4,
    "idea": "The root locus shows where the closed-loop poles go as the gain grows. It is how you see the effect of gain on stability and speed.",
    "remember": "The locus starts at open-loop poles and ends at zeros. It is symmetric about the real axis. Real-axis segments lie to the left of an odd number of poles plus zeros.",
    "watch": "The locus is drawn for positive gain. Negative gain flips the real-axis rule.",
    "formulas": [
     {
      "label": "Magnitude condition",
      "tex": "|K\\,G(s)H(s)|=1"
     },
     {
      "label": "Angle condition",
      "tex": "\\angle G(s)H(s)=(2k+1)\\,180^\\circ"
     },
     {
      "label": "Asymptote angles",
      "tex": "\\theta_k=\\dfrac{(2k+1)\\,180^\\circ}{n-m}"
     },
     {
      "label": "Centroid",
      "tex": "\\sigma_a=\\dfrac{\\sum p_i-\\sum z_i}{n-m}"
     },
     {
      "label": "Real-axis rule",
      "tex": "\\text{a point lies on the locus if an odd number of poles and zeros are to its right}"
     },
     {
      "label": "Number of asymptotes",
      "tex": "P-Z"
     },
     {
      "label": "Gain at a point",
      "tex": "K=\\dfrac{\\prod|s-p_i|}{\\prod|s-z_i|}"
     },
     {
      "label": "Breakaway points",
      "tex": "\\dfrac{dK}{ds}=0"
     },
     {
      "label": "Departure angle",
      "tex": "\\theta_d=180^\\circ+\\sum\\angle(\\text{zeros})-\\sum\\angle(\\text{other poles})"
     }
    ],
    "words": 70
   },
   {
    "id": "freq-resp",
    "title": "Bode and Nyquist",
    "subject": "eec-204",
    "lane": "control",
    "sem": 4,
    "idea": "The response to sinusoids over all frequencies shows stability and margins without solving for poles.",
    "remember": "Bode plots log magnitude and phase against log frequency. Gain and phase margin show how far the loop is from instability. Nyquist counts encirclements of minus one.",
    "watch": "Margins assume a stable open loop. With open-loop right-half-plane poles use the full Nyquist count.",
    "formulas": [
     {
      "label": "Frequency response",
      "tex": "G(j\\omega)=|G|\\,e^{j\\varphi}"
     },
     {
      "label": "Bode magnitude",
      "tex": "20\\log_{10}|G(j\\omega)|\\ \\text{dB}"
     },
     {
      "label": "Gain margin",
      "tex": "GM=\\dfrac{1}{|G(j\\omega_{pc})|}"
     },
     {
      "label": "Phase margin",
      "tex": "PM=180^\\circ+\\angle G(j\\omega_{gc})"
     },
     {
      "label": "Decibels",
      "tex": "|G|_{dB}=20\\log_{10}|G|"
     },
     {
      "label": "Simple pole",
      "tex": "G=\\dfrac1{1+s/\\omega_c}:\\ \\text{slope}\\ -20\\ \\text{dB/dec},\\quad \\angle G=-\\tan^{-1}\\dfrac{\\omega}{\\omega_c}"
     },
     {
      "label": "Gain and phase crossover",
      "tex": "|G(j\\omega_{gc})|=1,\\qquad \\angle G(j\\omega_{pc})=-180^\\circ"
     },
     {
      "label": "Resonant peak",
      "tex": "M_r=\\dfrac{1}{2\\zeta\\sqrt{1-\\zeta^2}},\\qquad \\omega_r=\\omega_n\\sqrt{1-2\\zeta^2}"
     },
     {
      "label": "Rule of thumb",
      "tex": "\\zeta\\approx\\dfrac{PM}{100}"
     },
     {
      "label": "Nyquist criterion",
      "tex": "Z=N+P"
     }
    ],
    "words": 57
   },
   {
    "id": "compensation",
    "title": "PID and compensation",
    "subject": "eec-204",
    "lane": "control",
    "sem": 4,
    "idea": "When the plant alone does not meet specifications, a controller reshapes the loop. PID, lag and lead are the standard tools.",
    "remember": "P speeds up, I removes steady-state error, D adds damping. Lead adds phase near crossover, lag lifts low-frequency gain.",
    "watch": "Integral action can wind up when the actuator saturates.",
    "formulas": [
     {
      "label": "PID",
      "tex": "C(s)=K_p+\\dfrac{K_i}{s}+K_ds"
     },
     {
      "label": "Lead network",
      "tex": "\\dfrac{1+aTs}{1+Ts},\\quad a>1"
     },
     {
      "label": "Maximum lead",
      "tex": "\\sin\\varphi_m=\\dfrac{a-1}{a+1}"
     },
     {
      "label": "PI controller",
      "tex": "G_c(s)=K_p+\\dfrac{K_i}{s}"
     },
     {
      "label": "PD controller",
      "tex": "G_c(s)=K_p+K_ds"
     },
     {
      "label": "Lead parameter",
      "tex": "\\alpha=\\dfrac{1-\\sin\\phi_m}{1+\\sin\\phi_m},\\qquad \\omega_m=\\dfrac1{T\\sqrt\\alpha}"
     },
     {
      "label": "Lag network",
      "tex": "G_c(s)=\\dfrac{1+sT}{1+s\\beta T},\\qquad \\beta>1"
     },
     {
      "label": "Ziegler-Nichols PID",
      "tex": "K_p=0.6K_u,\\qquad T_i=0.5T_u,\\qquad T_d=0.125T_u"
     }
    ],
    "words": 49
   },
   {
    "id": "energy-conv",
    "title": "Energy conversion",
    "subject": "eec-206",
    "lane": "machines",
    "sem": 4,
    "idea": "A machine converts electrical to mechanical energy through a magnetic field. Torque comes from how the stored field energy changes with position.",
    "remember": "Torque is the rate of change of co-energy with angle at constant current. Reluctance torque pulls toward minimum reluctance.",
    "watch": "Do not forget losses. The air gap energy is only part of the input.",
    "formulas": [
     {
      "label": "Stored field energy",
      "tex": "W=\\tfrac12Li^2"
     },
     {
      "label": "Torque from co-energy",
      "tex": "T=\\left.\\dfrac{\\partial W'_c}{\\partial\\theta}\\right|_{i}"
     },
     {
      "label": "Reluctance torque",
      "tex": "T=\\tfrac12i^2\\dfrac{dL}{d\\theta}"
     },
     {
      "label": "Plunger force",
      "tex": "F=\\dfrac{i^2}{2}\\dfrac{dL}{dx}"
     },
     {
      "label": "Induced emf",
      "tex": "e=\\dfrac{d\\lambda}{dt}"
     },
     {
      "label": "Energy balance",
      "tex": "P_{elec}=P_{mech}+P_{loss}+\\dfrac{dW_f}{dt}"
     },
     {
      "label": "Torque and power",
      "tex": "T=\\dfrac{P_{mech}}{\\omega_m}"
     }
    ],
    "words": 55
   },
   {
    "id": "dc-machine",
    "title": "DC machines",
    "subject": "eec-206",
    "lane": "machines",
    "sem": 4,
    "idea": "In a DC machine, the commutator keeps torque in one direction. The same machine is a motor or a generator depending on the direction of power.",
    "remember": "E = k phi omega and T = k phi I_a. Speed falls with load. Field weakening raises speed above base.",
    "watch": "A shunt motor with an open field winding runs away. Never open the field circuit under load.",
    "formulas": [
     {
      "label": "Back emf",
      "tex": "E_a=k\\phi\\omega"
     },
     {
      "label": "Torque",
      "tex": "T=k\\phi I_a"
     },
     {
      "label": "Motor voltage equation",
      "tex": "V=E_a+I_aR_a"
     },
     {
      "label": "Speed",
      "tex": "\\omega=\\dfrac{V-I_aR_a}{k\\phi}"
     },
     {
      "label": "EMF equation",
      "tex": "E_a=\\dfrac{P\\phi ZN}{60A}"
     },
     {
      "label": "Torque equation",
      "tex": "T=\\dfrac{P\\phi Z}{2\\pi A}I_a"
     },
     {
      "label": "Power developed",
      "tex": "P_{dev}=E_aI_a=T\\omega"
     },
     {
      "label": "Speed regulation",
      "tex": "SR=\\dfrac{N_{nl}-N_{fl}}{N_{fl}}"
     },
     {
      "label": "Efficiency",
      "tex": "\\eta=\\dfrac{P_{out}}{P_{out}+P_{loss}}"
     }
    ],
    "words": 64
   },
   {
    "id": "induction",
    "title": "Induction machine",
    "subject": "eec-206",
    "lane": "machines",
    "sem": 4,
    "idea": "A rotating stator field induces current in the rotor, which then follows the field a little slower. The difference is slip.",
    "remember": "Slip s = (Ns minus N) over Ns. Torque peaks at a slip set by the rotor resistance. The per-phase equivalent circuit is a transformer with a variable resistance.",
    "watch": "At standstill the rotor frequency equals the supply frequency. It falls to s times that as the rotor speeds up.",
    "formulas": [
     {
      "label": "Synchronous speed",
      "tex": "N_s=\\dfrac{120f}{P}"
     },
     {
      "label": "Slip",
      "tex": "s=\\dfrac{N_s-N}{N_s},\\qquad f_r=sf"
     },
     {
      "label": "Slip at maximum torque",
      "tex": "s_m\\approx\\dfrac{R_2'}{X_1+X_2'}"
     },
     {
      "label": "Air-gap power split",
      "tex": "P_{ag}:P_{mech}:P_{cu2}=1:(1-s):s"
     },
     {
      "label": "Rotor speed",
      "tex": "N_r=(1-s)N_s"
     },
     {
      "label": "Rotor frequency",
      "tex": "f_r=s\\,f_s"
     },
     {
      "label": "Rotor copper loss",
      "tex": "P_{cu2}=s\\,P_{ag},\\qquad P_{mech}=(1-s)P_{ag}"
     },
     {
      "label": "Torque",
      "tex": "T=\\dfrac{3}{\\omega_s}\\,\\dfrac{V_{th}^2\\,R_2/s}{(R_{th}+R_2/s)^2+(X_{th}+X_2)^2}"
     },
     {
      "label": "Maximum torque",
      "tex": "T_{max}=\\dfrac{3}{2\\omega_s}\\dfrac{V_{th}^2}{R_{th}+\\sqrt{R_{th}^2+(X_{th}+X_2)^2}}"
     }
    ],
    "words": 70
   },
   {
    "id": "synchronous",
    "title": "Synchronous machine",
    "subject": "eec-206",
    "lane": "machines",
    "sem": 4,
    "idea": "The rotor field locks to the rotating stator field. Power flow is controlled by the angle between them, and reactive power by field current.",
    "remember": "P = E V sin(delta) over X_s. Over-excited machines supply reactive power. V curves show armature current against field current.",
    "watch": "Past a delta of 90 degrees the machine loses synchronism. Hunting is a rotor oscillation around the locked position.",
    "formulas": [
     {
      "label": "Synchronous speed",
      "tex": "N_s=\\dfrac{120f}{P}"
     },
     {
      "label": "Generator equation",
      "tex": "E=V+I(R_a+jX_s)"
     },
     {
      "label": "Power-angle",
      "tex": "P=\\dfrac{EV}{X_s}\\sin\\delta"
     },
     {
      "label": "Voltage regulation",
      "tex": "VR=\\dfrac{E-V}{V}\\times100\\%"
     },
     {
      "label": "EMF per phase",
      "tex": "E_f=4.44\\,f\\,N\\,\\phi\\,k_w"
     },
     {
      "label": "Voltage equation",
      "tex": "E_f=V_t+I_a(R_a+jX_s)"
     },
     {
      "label": "Salient-pole power",
      "tex": "P=\\dfrac{VE}{X_d}\\sin\\delta+\\dfrac{V^2}{2}\\left(\\dfrac1{X_q}-\\dfrac1{X_d}\\right)\\sin2\\delta"
     },
     {
      "label": "Short-circuit ratio",
      "tex": "SCR=\\dfrac{1}{X_s\\ (\\text{pu})}"
     }
    ],
    "words": 63
   },
   {
    "id": "xf",
    "title": "Transformer equivalent circuit",
    "subject": "eec-206",
    "lane": "machines",
    "sem": 4,
    "idea": "A real transformer is an ideal one plus the leakage reactances, winding resistances and a magnetising branch. The equivalent circuit predicts regulation and efficiency.",
    "remember": "Refer everything to one side with the turns ratio squared. Open-circuit test gives the core branch, short-circuit test gives the series branch.",
    "watch": "Do not refer impedances without squaring the ratio.",
    "formulas": [
     {
      "label": "Turns ratio",
      "tex": "\\dfrac{V_1}{V_2}=\\dfrac{N_1}{N_2}=\\dfrac{I_2}{I_1}=a"
     },
     {
      "label": "Referring to primary",
      "tex": "Z_2'=a^2Z_2"
     },
     {
      "label": "Regulation",
      "tex": "VR=\\dfrac{V_{nl}-V_{fl}}{V_{fl}}"
     },
     {
      "label": "Efficiency",
      "tex": "\\eta=\\dfrac{P_{out}}{P_{out}+P_{cu}+P_{core}}"
     },
     {
      "label": "EMF equation",
      "tex": "E=4.44\\,f\\,N\\,\\phi_m"
     },
     {
      "label": "Equivalent resistance and reactance",
      "tex": "R_{eq}=R_1+a^2R_2,\\qquad X_{eq}=X_1+a^2X_2"
     },
     {
      "label": "Open-circuit test",
      "tex": "R_c=\\dfrac{V_0^2}{P_0}"
     },
     {
      "label": "Short-circuit test",
      "tex": "R_{eq}=\\dfrac{P_{sc}}{I_{sc}^2}"
     },
     {
      "label": "Maximum efficiency",
      "tex": "P_{cu}=P_{core},\\qquad x=\\sqrt{\\dfrac{P_{core}}{P_{cu,fl}}}"
     }
    ],
    "words": 54
   },
   {
    "id": "xf3",
    "title": "Three-phase transformers",
    "subject": "eec-206",
    "lane": "machines",
    "sem": 4,
    "idea": "Three windings in star or delta set the voltage ratio and the phase shift between primary and secondary. The connection also decides how harmonics and faults behave.",
    "remember": "Delta-star shifts 30 degrees. The ratio of line voltages is not the turns ratio unless both sides are the same connection.",
    "watch": "Parallel operation needs the same phase shift and polarity, not just the same ratio.",
    "formulas": [
     {
      "label": "Star-delta line voltage ratio",
      "tex": "\\dfrac{V_{L1}}{V_{L2}}=\\dfrac{\\sqrt3\\,N_1}{N_2}"
     },
     {
      "label": "Delta-delta line voltage ratio",
      "tex": "\\dfrac{V_{L1}}{V_{L2}}=\\dfrac{N_1}{N_2}"
     },
     {
      "label": "Power",
      "tex": "S=\\sqrt3\\,V_LI_L"
     },
     {
      "label": "Open delta capacity",
      "tex": "S_V=\\sqrt3\\,S_{1\\phi}"
     },
     {
      "label": "Delta-star",
      "tex": "\\dfrac{V_{L1}}{V_{L2}}=\\dfrac{N_1}{\\sqrt3\\,N_2}"
     },
     {
      "label": "Phase displacement",
      "tex": "\\text{Dyn11: LV leads HV by }30^\\circ"
     },
     {
      "label": "Per-phase rating",
      "tex": "S=3V_{ph}I_{ph}"
     }
    ],
    "words": 62
   },
   {
    "id": "per-unit",
    "title": "Per-unit system",
    "subject": "eec-208",
    "lane": "power",
    "sem": 4,
    "idea": "Per-unit divides every quantity by a base value so a network with many voltage levels reads as one network with one set of numbers.",
    "remember": "Pick base MVA once and base voltage on each side of each transformer. Z_pu(new) = Z_pu(old) times (S_new over S_old) times (V_old over V_new) squared.",
    "watch": "Changing base on a transformer reactance is a classic exam slip. Square the voltage ratio.",
    "formulas": [
     {
      "label": "Per-unit value",
      "tex": "Z_{pu}=\\dfrac{Z}{Z_{base}}"
     },
     {
      "label": "Base impedance",
      "tex": "Z_{base}=\\dfrac{V_{base}^2}{S_{base}}"
     },
     {
      "label": "Change of base",
      "tex": "Z_{pu,new}=Z_{pu,old}\\,\\dfrac{S_{new}}{S_{old}}\\left(\\dfrac{V_{old}}{V_{new}}\\right)^2"
     },
     {
      "label": "Base current",
      "tex": "I_{base}=\\dfrac{S_{base}}{\\sqrt3\\,V_{base}}"
     },
     {
      "label": "Definition",
      "tex": "Z_{pu}=\\dfrac{Z_\\Omega}{Z_{base}},\\qquad S_{pu}=\\dfrac{S}{S_{base}}"
     },
     {
      "label": "Across a transformer",
      "tex": "V_{base,2}=V_{base,1}\\dfrac{V_{2,rated}}{V_{1,rated}}"
     },
     {
      "label": "Fault MVA",
      "tex": "S_{sc}=\\dfrac{S_{base}}{Z_{pu}}"
     }
    ],
    "words": 64
   },
   {
    "id": "line-params",
    "title": "Line parameters",
    "subject": "eec-208",
    "lane": "power",
    "sem": 4,
    "idea": "A line has series resistance and inductance, and shunt capacitance. They depend on conductor size, spacing and length.",
    "remember": "Inductance and capacitance depend on geometric mean distance. Bundling reduces reactance and corona.",
    "watch": "Capacitance matters more as lines get longer or voltage gets higher.",
    "formulas": [
     {
      "label": "Inductance per phase",
      "tex": "L=2\\times10^{-7}\\ln\\dfrac{GMD}{GMR}\\ \\text{H/m}"
     },
     {
      "label": "Self GMR of a solid conductor",
      "tex": "r'=0.7788\\,r"
     },
     {
      "label": "Capacitance to neutral",
      "tex": "C_n=\\dfrac{2\\pi\\varepsilon_0}{\\ln(GMD/r)}"
     },
     {
      "label": "Resistance",
      "tex": "R=\\rho\\dfrac{l}{A}"
     },
     {
      "label": "Geometric mean distance",
      "tex": "GMD=\\sqrt[3]{D_{12}D_{23}D_{31}}"
     },
     {
      "label": "Reactance",
      "tex": "X_L=2\\pi fL"
     },
     {
      "label": "Bundled conductors",
      "tex": "D_s^{b}=\\sqrt{D_s\\,d}\\ \\ (\\text{two-bundle})"
     },
     {
      "label": "Charging current",
      "tex": "I_c=\\omega C V"
     }
    ],
    "words": 42
   },
   {
    "id": "line-models",
    "title": "Line models",
    "subject": "eec-208",
    "lane": "power",
    "sem": 4,
    "idea": "A transmission line is modelled as a two-port. Short lines are a series impedance, medium lines add shunt capacitance, long lines use distributed parameters.",
    "remember": "V_s = A V_r + B I_r. For a short line A is 1 and B is Z. The nominal pi splits the capacitance at the two ends.",
    "watch": "A lightly loaded line can have a higher receiving than sending voltage (Ferranti effect).",
    "formulas": [
     {
      "label": "ABCD relation",
      "tex": "V_s=AV_r+BI_r,\\qquad I_s=CV_r+DI_r"
     },
     {
      "label": "Short line",
      "tex": "A=D=1,\\quad B=Z,\\quad C=0"
     },
     {
      "label": "Nominal pi",
      "tex": "A=D=1+\\dfrac{YZ}{2},\\quad B=Z,\\quad C=Y\\left(1+\\dfrac{YZ}{4}\\right)"
     },
     {
      "label": "Regulation",
      "tex": "VR=\\dfrac{|V_{r,nl}|-|V_{r,fl}|}{|V_{r,fl}|}"
     },
     {
      "label": "Long line constants",
      "tex": "\\gamma=\\sqrt{zy},\\qquad Z_c=\\sqrt{z/y}"
     },
     {
      "label": "Long line ABCD",
      "tex": "A=D=\\cosh\\gamma l,\\quad B=Z_c\\sinh\\gamma l,\\quad C=\\dfrac{\\sinh\\gamma l}{Z_c}"
     },
     {
      "label": "Nominal T",
      "tex": "A=D=1+\\dfrac{YZ}{2},\\quad B=Z\\left(1+\\dfrac{YZ}{4}\\right)"
     },
     {
      "label": "Surge impedance loading",
      "tex": "SIL=\\dfrac{V_L^2}{Z_c}"
     },
     {
      "label": "Ferranti effect",
      "tex": "V_{r(nl)}=\\dfrac{V_s}{A}"
     }
    ],
    "words": 66
   },
   {
    "id": "travelling",
    "title": "Travelling waves",
    "subject": "eec-208",
    "lane": "power",
    "sem": 4,
    "idea": "A sudden change on a line sends a wave down it. At a junction the wave is partly reflected and partly transmitted.",
    "remember": "Characteristic impedance Z0 = sqrt(L over C). The reflection coefficient is (Z_load minus Z0) over (Z_load plus Z0).",
    "watch": "Waves travel near the speed of light, so protection decisions based on them happen in milliseconds.",
    "formulas": [
     {
      "label": "Surge impedance",
      "tex": "Z_0=\\sqrt{L/C}"
     },
     {
      "label": "Velocity",
      "tex": "v=\\dfrac{1}{\\sqrt{LC}}"
     },
     {
      "label": "Reflection coefficient",
      "tex": "\\rho=\\dfrac{Z_L-Z_0}{Z_L+Z_0}"
     },
     {
      "label": "Transmission coefficient",
      "tex": "\\tau=\\dfrac{2Z_L}{Z_L+Z_0}"
     },
     {
      "label": "Current wave",
      "tex": "i=\\dfrac{v}{Z_c}"
     },
     {
      "label": "Transmitted wave",
      "tex": "\\tau=1+\\Gamma=\\dfrac{2Z_L}{Z_L+Z_c}"
     },
     {
      "label": "Open and short end",
      "tex": "\\Gamma_{open}=+1,\\qquad \\Gamma_{short}=-1"
     }
    ],
    "words": 56
   },
   {
    "id": "meters",
    "title": "Meters and wattmeters",
    "subject": "eec-202",
    "lane": "measure",
    "sem": 4,
    "idea": "Analog instruments turn a current into a deflection. Choice of meter type decides what it reads, whether average, RMS or power.",
    "remember": "PMMC reads the DC average. Moving iron reads RMS. A dynamometer wattmeter reads real power.",
    "watch": "A PMMC meter on AC reads zero, not RMS.",
    "formulas": [
     {
      "label": "Shunt (ammeter range)",
      "tex": "R_{sh}=\\dfrac{I_mR_m}{I-I_m}"
     },
     {
      "label": "Multiplier (voltmeter range)",
      "tex": "R_s=\\dfrac{V}{I_m}-R_m"
     },
     {
      "label": "Wattmeter reading",
      "tex": "P=VI\\cos\\varphi"
     },
     {
      "label": "PMMC deflection",
      "tex": "\\theta\\propto I"
     },
     {
      "label": "Voltmeter sensitivity",
      "tex": "S=\\dfrac{1}{I_{fs}}\\ \\ \\Omega/V"
     },
     {
      "label": "Form factor",
      "tex": "FF=\\dfrac{V_{rms}}{V_{avg}}=1.11\\ \\ (\\text{sine})"
     },
     {
      "label": "Loading error",
      "tex": "\\%\\text{error}=\\dfrac{V_{measured}-V_{true}}{V_{true}}\\times100"
     },
     {
      "label": "Energy",
      "tex": "E=\\int P\\,dt"
     }
    ],
    "words": 45
   },
   {
    "id": "bridges",
    "title": "AC bridges",
    "subject": "eec-202",
    "lane": "measure",
    "sem": 4,
    "idea": "A bridge compares an unknown impedance with known ones. When the detector shows zero, the balance equations give the unknown.",
    "remember": "Balance requires both the magnitude and phase equations. Maxwell and Hay bridges measure inductance, Schering measures capacitance.",
    "watch": "Balance both conditions, not just one, or the detector never reaches zero.",
    "formulas": [
     {
      "label": "Balance condition",
      "tex": "Z_1Z_4=Z_2Z_3"
     },
     {
      "label": "Maxwell-Wien bridge",
      "tex": "L_x=R_2R_3C_1,\\qquad R_x=\\dfrac{R_2R_3}{R_1}"
     },
     {
      "label": "Schering bridge",
      "tex": "C_x=C_2\\dfrac{R_4}{R_3}"
     },
     {
      "label": "Wheatstone",
      "tex": "R_x=R_3\\dfrac{R_2}{R_1}"
     },
     {
      "label": "Hay bridge",
      "tex": "L_x=\\dfrac{R_2R_3C}{1+\\omega^2C^2R_1^2}"
     },
     {
      "label": "Wien bridge",
      "tex": "f=\\dfrac{1}{2\\pi RC}"
     },
     {
      "label": "Quality and dissipation factors",
      "tex": "Q=\\dfrac{\\omega L}{R},\\qquad D=\\tan\\delta=\\omega CR"
     }
    ],
    "words": 49
   },
   {
    "id": "inst-xf",
    "title": "Instrument transformers",
    "subject": "eec-202",
    "lane": "measure",
    "sem": 4,
    "idea": "Current and voltage transformers scale large values down so meters and relays can read them safely.",
    "remember": "CT secondary is usually 1 A or 5 A. VT secondary is usually 110 V. Ratio and phase-angle errors set the accuracy class.",
    "watch": "Never open a CT secondary while the primary is energised.",
    "formulas": [
     {
      "label": "Burden",
      "tex": "S=V_sI_s"
     },
     {
      "label": "Ratio error",
      "tex": "\\epsilon=\\dfrac{K_nI_s-I_p}{I_p}\\times100\\%"
     },
     {
      "label": "CT ratio",
      "tex": "\\dfrac{I_p}{I_s}=\\dfrac{N_s}{N_p}"
     },
     {
      "label": "VT ratio",
      "tex": "\\dfrac{V_p}{V_s}=\\dfrac{N_p}{N_s}"
     },
     {
      "label": "Burden in VA",
      "tex": "S_b=I_s^2\\,Z_b"
     },
     {
      "label": "Percentage error",
      "tex": "\\%\\text{error}=\\dfrac{K_nI_s-I_p}{I_p}\\times100"
     }
    ],
    "words": 49
   },
   {
    "id": "ybus",
    "title": "Network matrices (Ybus, Zbus)",
    "subject": "eec-301",
    "lane": "power",
    "sem": 5,
    "idea": "Ybus relates bus currents to bus voltages for the whole network. It is the starting point of load flow and fault studies.",
    "remember": "Diagonal entry is the sum of admittances at a bus. Off-diagonal is minus the admittance between two buses. Zbus is the inverse of Ybus.",
    "watch": "Ybus is sparse, so never invert it for a large system. Solve by factorisation.",
    "formulas": [
     {
      "label": "Network equation",
      "tex": "\\mathbf{I}=Y_{bus}\\mathbf{V}"
     },
     {
      "label": "Impedance matrix",
      "tex": "Z_{bus}=Y_{bus}^{-1}"
     },
     {
      "label": "Diagonal and off-diagonal",
      "tex": "Y_{ii}=\\sum_{j}y_{ij}+y_{i0},\\qquad Y_{ij}=-y_{ij}"
     },
     {
      "label": "Bus injection",
      "tex": "I_i=\\sum_jY_{ij}V_j,\\qquad S_i=V_iI_i^{*}"
     },
     {
      "label": "Kron reduction",
      "tex": "Y_{red}=Y_{AA}-Y_{AB}Y_{BB}^{-1}Y_{BA}"
     }
    ],
    "words": 60
   },
   {
    "id": "load-flow",
    "title": "Load flow",
    "subject": "eec-301",
    "lane": "power",
    "sem": 5,
    "idea": "Given the generation and load, load flow finds every bus voltage and every line flow in steady state.",
    "remember": "Bus types are slack, PV and PQ. Gauss-Seidel is simple, Newton-Raphson converges quickly, fast decoupled trades accuracy for speed.",
    "watch": "The equations are nonlinear, so a poor initial guess can fail to converge.",
    "formulas": [
     {
      "label": "Real power at bus i",
      "tex": "P_i=\\sum_k|V_iV_kY_{ik}|\\cos(\\theta_{ik}+\\delta_k-\\delta_i)"
     },
     {
      "label": "Reactive power at bus i",
      "tex": "Q_i=-\\sum_k|V_iV_kY_{ik}|\\sin(\\theta_{ik}+\\delta_k-\\delta_i)"
     },
     {
      "label": "Gauss-Seidel update",
      "tex": "V_i^{(k+1)}=\\dfrac{1}{Y_{ii}}\\left(\\dfrac{P_i-jQ_i}{V_i^{(k)*}}-\\sum_{j\\neq i}Y_{ij}V_j\\right)"
     },
     {
      "label": "Mismatch",
      "tex": "\\Delta P_i=P_i^{sp}-P_i^{calc},\\qquad \\Delta Q_i=Q_i^{sp}-Q_i^{calc}"
     },
     {
      "label": "Newton-Raphson step",
      "tex": "\\begin{pmatrix}\\Delta P\\\\ \\Delta Q\\end{pmatrix}=\\begin{pmatrix}J_1&J_2\\\\ J_3&J_4\\end{pmatrix}\\begin{pmatrix}\\Delta\\delta\\\\ \\Delta|V|\\end{pmatrix}"
     },
     {
      "label": "Line flow and loss",
      "tex": "S_{ij}=V_iI_{ij}^{*},\\qquad S_{loss}=S_{ij}+S_{ji}"
     },
     {
      "label": "DC load flow",
      "tex": "P_{ij}=\\dfrac{\\delta_i-\\delta_j}{x_{ij}}"
     }
    ],
    "words": 50
   },
   {
    "id": "short-circuit",
    "title": "Short-circuit analysis",
    "subject": "eec-301",
    "lane": "power",
    "sem": 5,
    "idea": "A fault draws a large current. Knowing how large decides the breaker rating and the relay setting.",
    "remember": "Three-phase faults use only the positive sequence network. Unbalanced faults connect the sequence networks in series or parallel depending on the fault type.",
    "watch": "Pre-fault voltage is taken as 1.0 per unit. Do not use load currents unless asked.",
    "formulas": [
     {
      "label": "Three-phase fault",
      "tex": "I_f=\\dfrac{V_{pf}}{Z_{th}}"
     },
     {
      "label": "Single line to ground",
      "tex": "I_f=\\dfrac{3V_{pf}}{Z_1+Z_2+Z_0}"
     },
     {
      "label": "Line to line",
      "tex": "I_f=\\dfrac{\\sqrt3\\,V_{pf}}{Z_1+Z_2}"
     },
     {
      "label": "Fault level",
      "tex": "S_f=\\dfrac{S_{base}}{Z_{pu}}"
     },
     {
      "label": "Fault current at bus k",
      "tex": "I_f=\\dfrac{V_k(0)}{Z_{kk}+Z_f}"
     },
     {
      "label": "Voltage at another bus",
      "tex": "V_i=V_i(0)-Z_{ik}I_f"
     },
     {
      "label": "Fault MVA",
      "tex": "MVA_{sc}=\\sqrt3\\,V_LI_f"
     },
     {
      "label": "Per-unit fault current",
      "tex": "I_f=\\dfrac{1}{X_{pu}}"
     }
    ],
    "words": 55
   },
   {
    "id": "ps-stability",
    "title": "Power system stability",
    "subject": "eec-301",
    "lane": "power",
    "sem": 5,
    "idea": "After a disturbance, do the generators stay in step? The swing equation and the equal-area criterion answer this.",
    "remember": "Swing equation is H over (pi f) times d2delta/dt2 = Pm minus Pe. Equal-area criterion says accelerating area equals decelerating area at the critical clearing angle.",
    "watch": "Faster fault clearing is the most effective way to improve transient stability.",
    "formulas": [
     {
      "label": "Swing equation",
      "tex": "\\dfrac{2H}{\\omega_s}\\dfrac{d^2\\delta}{dt^2}=P_m-P_e"
     },
     {
      "label": "Power-angle curve",
      "tex": "P_e=P_{max}\\sin\\delta"
     },
     {
      "label": "Equal-area criterion",
      "tex": "\\int_{\\delta_0}^{\\delta_c}(P_m-P_e)\\,d\\delta=\\int_{\\delta_c}^{\\delta_m}(P_e-P_m)\\,d\\delta"
     },
     {
      "label": "Inertia constant",
      "tex": "H=\\dfrac{\\text{stored kinetic energy}}{S_{rated}},\\qquad M=\\dfrac{2H}{\\omega_s}"
     },
     {
      "label": "Steady-state limit",
      "tex": "P_{max}=\\dfrac{EV}{X}"
     },
     {
      "label": "Synchronising coefficient",
      "tex": "\\dfrac{dP_e}{d\\delta}=P_{max}\\cos\\delta_0"
     },
     {
      "label": "Swing frequency",
      "tex": "\\omega_n=\\sqrt{\\dfrac{\\omega_s\\,P_{max}\\cos\\delta_0}{2H}}"
     },
     {
      "label": "Critical clearing angle",
      "tex": "\\cos\\delta_{cr}=\\dfrac{P_m}{P_{max}}(\\delta_{max}-\\delta_0)+\\cos\\delta_{max}"
     }
    ],
    "words": 56
   },
   {
    "id": "econ",
    "title": "Economic dispatch",
    "subject": "eec-301",
    "lane": "power",
    "sem": 5,
    "idea": "Share the load among generators at the least total cost. At the optimum all units run at the same incremental cost.",
    "remember": "Equal incremental cost, d(cost) over d(power) equal for all units, subject to the generation limits. Losses add a penalty factor.",
    "watch": "A unit at its limit drops out of the equal-cost rule and is held at the limit.",
    "formulas": [
     {
      "label": "Quadratic cost",
      "tex": "C_i=a_i+b_iP_i+c_iP_i^2"
     },
     {
      "label": "Equal incremental cost",
      "tex": "\\dfrac{dC_i}{dP_i}=\\lambda\\;\\Rightarrow\\;\\lambda=b_i+2c_iP_i"
     },
     {
      "label": "Demand balance",
      "tex": "\\sum_iP_i=P_D"
     },
     {
      "label": "Incremental cost",
      "tex": "\\lambda=\\dfrac{dC_i}{dP_i}"
     },
     {
      "label": "With transmission losses",
      "tex": "\\lambda=\\dfrac{IC_i}{1-\\partial P_L/\\partial P_i}"
     },
     {
      "label": "Loss formula",
      "tex": "P_L=\\sum_i\\sum_jP_iB_{ij}P_j"
     },
     {
      "label": "Lambda iteration",
      "tex": "P_i=\\dfrac{\\lambda-b_i}{2c_i}"
     }
    ],
    "words": 58
   },
   {
    "id": "lfc",
    "title": "Load-frequency control",
    "subject": "eec-301",
    "lane": "power",
    "sem": 5,
    "idea": "Frequency falls when load exceeds generation. Governors respond first, then supplementary control restores frequency and tie-line flows.",
    "remember": "Speed regulation R sets how much frequency drops per unit of power. Primary control is the governor, secondary is AGC.",
    "watch": "Primary control alone leaves a steady frequency error.",
    "formulas": [
     {
      "label": "Speed regulation",
      "tex": "R=-\\dfrac{\\Delta f}{\\Delta P}"
     },
     {
      "label": "Steady-state frequency drop",
      "tex": "\\Delta f=-\\dfrac{\\Delta P_D}{1/R+D}"
     },
     {
      "label": "Area control error",
      "tex": "ACE=\\Delta P_{tie}+B\\,\\Delta f"
     },
     {
      "label": "Swing equation (frequency)",
      "tex": "2H\\dfrac{d\\Delta f}{dt}=\\Delta P_m-\\Delta P_L-D\\,\\Delta f"
     },
     {
      "label": "Frequency bias",
      "tex": "\\beta=D+\\dfrac1R"
     },
     {
      "label": "Governor and turbine",
      "tex": "G_g=\\dfrac{1}{1+sT_g},\\qquad G_t=\\dfrac{1}{1+sT_t}"
     },
     {
      "label": "Power system block",
      "tex": "G_p=\\dfrac{K_p}{1+sT_p},\\qquad K_p=\\dfrac1D"
     },
     {
      "label": "Tie-line flow",
      "tex": "\\Delta P_{tie}=2\\pi T_{12}\\int(\\Delta f_1-\\Delta f_2)\\,dt"
     }
    ],
    "words": 45
   },
   {
    "id": "relaying",
    "title": "Protective relaying",
    "subject": "eec-301",
    "lane": "power",
    "sem": 5,
    "idea": "A relay senses a fault and trips the breaker. Setting decides which relay acts first, so only the faulty section is isolated.",
    "remember": "Overcurrent relays coordinate with time delay. Distance relays measure impedance to the fault.",
    "watch": "Relays must be selective and fast. A relay that trips too slowly or too widely is as bad as one that fails to trip.",
    "formulas": [
     {
      "label": "Plug setting multiplier",
      "tex": "PSM=\\dfrac{I_{fault}}{I_{pickup}\\times CT\\ ratio}"
     },
     {
      "label": "IDMT (normal inverse)",
      "tex": "t=\\dfrac{0.14\\,TMS}{PSM^{0.02}-1}"
     },
     {
      "label": "Impedance seen by a distance relay",
      "tex": "Z=\\dfrac{V}{I}"
     },
     {
      "label": "Plug setting",
      "tex": "I_{pickup}=PS\\times I_n,\\qquad PSM=\\dfrac{I_{fault}}{I_{pickup}}"
     },
     {
      "label": "Extremely inverse",
      "tex": "t=\\dfrac{80}{PSM^2-1}\\times TMS"
     },
     {
      "label": "Percentage differential",
      "tex": "I_{op}=|I_1-I_2|>k\\,I_{res}"
     },
     {
      "label": "Distance relay reach",
      "tex": "Z_{set}=0.8\\,Z_{line}\\ \\ (\\text{zone 1})"
     }
    ],
    "words": 59
   },
   {
    "id": "p-devices",
    "title": "Power devices",
    "subject": "eec-303",
    "lane": "pe",
    "sem": 5,
    "idea": "Switches for power use diodes, thyristors, MOSFETs and IGBTs. Each trades speed, voltage rating and conduction loss.",
    "remember": "A thyristor turns on with a gate pulse and off only when current falls to zero. MOSFETs switch fast at low voltage. IGBTs suit higher voltage.",
    "watch": "Switching losses grow with frequency and conduction losses with current. Both set the heat sink.",
    "formulas": [
     {
      "label": "Conduction loss",
      "tex": "P_c=V_{on}I\\qquad\\text{or}\\qquad I^2R_{DS(on)}"
     },
     {
      "label": "Switching loss",
      "tex": "P_{sw}\\approx f_s\\,(E_{on}+E_{off})"
     },
     {
      "label": "Junction temperature",
      "tex": "T_j=T_a+P\\,R_{\\theta}"
     },
     {
      "label": "Total loss",
      "tex": "P=P_{cond}+P_{sw}"
     },
     {
      "label": "MOSFET conduction loss",
      "tex": "P_{cond}=I_{rms}^2\\,R_{DS(on)}"
     },
     {
      "label": "Thermal path",
      "tex": "R_{\\theta ja}=R_{\\theta jc}+R_{\\theta cs}+R_{\\theta sa}"
     }
    ],
    "words": 58
   },
   {
    "id": "rectifiers",
    "title": "Controlled rectifiers",
    "subject": "eec-303",
    "lane": "pe",
    "sem": 5,
    "idea": "A diode rectifier gives a fixed DC output. Replacing diodes with thyristors lets you set the average output by delaying the firing angle.",
    "remember": "Average output falls as cos(alpha). Inductive loads let the output voltage go negative, which is inversion.",
    "watch": "Source inductance delays commutation, so the output is lower than the ideal formula.",
    "formulas": [
     {
      "label": "Single-phase full bridge, continuous",
      "tex": "V_o=\\dfrac{2V_m}{\\pi}\\cos\\alpha"
     },
     {
      "label": "Single-phase half wave, R load",
      "tex": "V_o=\\dfrac{V_m}{2\\pi}(1+\\cos\\alpha)"
     },
     {
      "label": "Three-phase full bridge",
      "tex": "V_o=\\dfrac{3V_{m,LL}}{\\pi}\\cos\\alpha"
     },
     {
      "label": "Single-phase full wave",
      "tex": "V_{dc}=\\dfrac{2V_m}{\\pi}"
     },
     {
      "label": "Ripple factor",
      "tex": "RF=\\sqrt{\\left(\\dfrac{V_{rms}}{V_{dc}}\\right)^2-1}"
     },
     {
      "label": "Rectification efficiency",
      "tex": "\\eta=\\dfrac{P_{dc}}{P_{ac}}"
     },
     {
      "label": "Three-phase half wave",
      "tex": "V_{dc}=\\dfrac{3\\sqrt3\\,V_m}{2\\pi}\\cos\\alpha"
     },
     {
      "label": "Overlap drop",
      "tex": "\\Delta V=\\dfrac{3\\omega L_s}{\\pi}I_d"
     },
     {
      "label": "Total harmonic distortion",
      "tex": "THD=\\sqrt{\\dfrac{I_{rms}^2}{I_1^2}-1}"
     }
    ],
    "words": 52
   },
   {
    "id": "dc-dc",
    "title": "DC-DC converters",
    "subject": "eec-303",
    "lane": "pe",
    "sem": 5,
    "idea": "A switch and an inductor can step a DC voltage up or down efficiently by adjusting the duty cycle.",
    "remember": "Buck is Vo = D Vin. Boost is Vo = Vin over (1 minus D). Inductor volt-seconds balance gives the relation.",
    "watch": "Light load can push the inductor current to zero (discontinuous mode), and the formula changes.",
    "formulas": [
     {
      "label": "Buck",
      "tex": "V_o=D\\,V_{in}"
     },
     {
      "label": "Boost",
      "tex": "V_o=\\dfrac{V_{in}}{1-D}"
     },
     {
      "label": "Buck-boost",
      "tex": "V_o=-\\dfrac{D}{1-D}V_{in}"
     },
     {
      "label": "Buck inductor ripple",
      "tex": "\\Delta i_L=\\dfrac{(V_{in}-V_o)\\,DT}{L}"
     },
     {
      "label": "Volt-second balance",
      "tex": "\\int_0^Tv_L\\,dt=0"
     },
     {
      "label": "Boost inductor ripple",
      "tex": "\\Delta I_L=\\dfrac{V_{in}\\,D\\,T}{L}"
     },
     {
      "label": "Buck output ripple",
      "tex": "\\Delta V_o=\\dfrac{\\Delta I_L}{8f_sC}"
     },
     {
      "label": "Critical inductance (buck)",
      "tex": "L_{crit}=\\dfrac{(1-D)R}{2f_s}"
     }
    ],
    "words": 55
   },
   {
    "id": "inverters",
    "title": "Inverters and PWM",
    "subject": "eec-303",
    "lane": "pe",
    "sem": 5,
    "idea": "An inverter makes AC from DC by switching. PWM sets the fundamental amplitude and frequency and pushes harmonics up where filtering is easy.",
    "remember": "Modulation index sets the fundamental amplitude. Sine-triangle comparison generates the gate pulses.",
    "watch": "The output also contains harmonics around the switching frequency. The filter must be sized for them.",
    "formulas": [
     {
      "label": "Modulation index",
      "tex": "m_a=\\dfrac{V_{control}}{V_{triangle}}"
     },
     {
      "label": "Full bridge, sine PWM fundamental",
      "tex": "V_{o1,peak}=m_a\\,V_{dc}"
     },
     {
      "label": "Full bridge, square wave fundamental",
      "tex": "V_{o1,peak}=\\dfrac{4V_{dc}}{\\pi}"
     },
     {
      "label": "Square-wave harmonics",
      "tex": "V_n=\\dfrac{4V_{dc}}{n\\pi}\\ \\ (n\\ \\text{odd, peak})"
     },
     {
      "label": "Frequency modulation ratio",
      "tex": "m_f=\\dfrac{f_{carrier}}{f_{ref}}"
     },
     {
      "label": "Six-step line voltage",
      "tex": "V_{LL(rms)}=0.816\\,V_{dc}"
     },
     {
      "label": "Three-phase sine PWM",
      "tex": "V_{LL(rms)}=\\dfrac{\\sqrt3}{2\\sqrt2}\\,m\\,V_{dc}"
     }
    ],
    "words": 51
   },
   {
    "id": "drives",
    "title": "Drives and V/f control",
    "subject": "eec-303",
    "lane": "pe",
    "sem": 5,
    "idea": "A drive controls motor speed and torque using a converter. V/f control keeps the flux constant by scaling voltage with frequency.",
    "remember": "Keep V over f constant below base speed. Above base the voltage stays at rated and the flux weakens.",
    "watch": "At low speed the stator resistance drop matters, so a voltage boost is added.",
    "formulas": [
     {
      "label": "Constant flux",
      "tex": "\\dfrac{V}{f}=\\text{const}\\;\\Rightarrow\\;\\phi\\approx\\text{const}"
     },
     {
      "label": "Synchronous speed",
      "tex": "N_s=\\dfrac{120f}{P}"
     },
     {
      "label": "DC drive speed",
      "tex": "\\omega=\\dfrac{V_a-I_aR_a}{k\\phi}"
     },
     {
      "label": "Motion equation",
      "tex": "T-T_L=J\\dfrac{d\\omega}{dt}"
     },
     {
      "label": "Field weakening",
      "tex": "\\omega>\\omega_{base}\\ \\Rightarrow\\ \\phi\\propto\\dfrac1\\omega"
     },
     {
      "label": "Starting resistor",
      "tex": "R_{start}=\\dfrac{V}{I_{max}}-R_a"
     },
     {
      "label": "Regenerative braking",
      "tex": "E_a>V\\ \\Rightarrow\\ \\text{current reverses}"
     }
    ],
    "words": 54
   }
  ],
  "edges": [
   {
    "from": "matrices",
    "to": "ybus",
    "kind": "needs",
    "why": "Ybus is a matrix, and every load-flow or fault study solves a linear system with it.",
    "src": "assumed"
   },
   {
    "from": "odes",
    "to": "modelling",
    "kind": "needs",
    "why": "A physical model is written as a differential equation first.",
    "src": "assumed"
   },
   {
    "from": "odes",
    "to": "rlc",
    "kind": "needs",
    "why": "An RLC transient is a second-order linear ODE with a forcing term.",
    "src": "syl"
   },
   {
    "from": "odes",
    "to": "time-resp",
    "kind": "needs",
    "why": "First- and second-order responses are the solutions of their ODEs.",
    "src": "syl"
   },
   {
    "from": "lti",
    "to": "laplace",
    "kind": "helps",
    "why": "The transform is easier to follow once convolution with an impulse response is clear.",
    "src": "assumed"
   },
   {
    "from": "lti",
    "to": "tf",
    "kind": "needs",
    "why": "The transfer function is the Laplace transform of the impulse response.",
    "src": "assumed"
   },
   {
    "from": "lti",
    "to": "fourier-transform",
    "kind": "needs",
    "why": "The frequency response is the transform of the impulse response.",
    "src": "assumed"
   },
   {
    "from": "fourier-series",
    "to": "fourier-transform",
    "kind": "needs",
    "why": "The transform extends the series from periodic to general signals.",
    "src": "assumed"
   },
   {
    "from": "laplace",
    "to": "rlc",
    "kind": "needs",
    "why": "The syllabus solves RL, RC and RLC step and impulse responses with Laplace transforms.",
    "src": "syl, you"
   },
   {
    "from": "laplace",
    "to": "tf",
    "kind": "needs",
    "why": "A transfer function is a ratio of Laplace transforms with zero initial conditions.",
    "src": "syl, you"
   },
   {
    "from": "laplace",
    "to": "netfn",
    "kind": "needs",
    "why": "Driving-point and transfer functions are rational functions in s.",
    "src": "syl, you"
   },
   {
    "from": "fourier-series",
    "to": "rectifiers",
    "kind": "helps",
    "why": "Output harmonics and ripple are found from a Fourier series.",
    "src": "assumed"
   },
   {
    "from": "fourier-transform",
    "to": "freq-resp",
    "kind": "helps",
    "why": "Frequency response is the transform evaluated on the j omega axis.",
    "src": "assumed"
   },
   {
    "from": "kvl",
    "to": "phasors",
    "kind": "needs",
    "why": "Phasor analysis applies the same circuit laws to complex impedances.",
    "src": "assumed"
   },
   {
    "from": "kvl",
    "to": "theorems",
    "kind": "needs",
    "why": "Thevenin and superposition are derived from the circuit laws.",
    "src": "assumed"
   },
   {
    "from": "kvl",
    "to": "modelling",
    "kind": "helps",
    "why": "Electrical models in control start from the circuit laws.",
    "src": "assumed"
   },
   {
    "from": "phasors",
    "to": "theorems",
    "kind": "needs",
    "why": "AC network theorems are phasor versions of the DC ones.",
    "src": "syl"
   },
   {
    "from": "phasors",
    "to": "three-phase",
    "kind": "needs",
    "why": "A balanced three-phase system is analysed one phase at a time as a phasor circuit.",
    "src": "syl"
   },
   {
    "from": "phasors",
    "to": "xf",
    "kind": "needs",
    "why": "The equivalent circuit is solved with phasors and impedances.",
    "src": "assumed"
   },
   {
    "from": "phasors",
    "to": "bridges",
    "kind": "needs",
    "why": "Bridge balance conditions are complex impedance equations.",
    "src": "syl"
   },
   {
    "from": "magnetic-circuits",
    "to": "coupled",
    "kind": "needs",
    "why": "Mutual inductance comes from flux linking two coils.",
    "src": "assumed"
   },
   {
    "from": "magnetic-circuits",
    "to": "energy-conv",
    "kind": "needs",
    "why": "Energy conversion works on the field energy stored in the magnetic circuit.",
    "src": "assumed"
   },
   {
    "from": "vector-calc",
    "to": "magnetic-circuits",
    "kind": "helps",
    "why": "Field laws behind flux and mmf are written in vector calculus.",
    "src": "assumed"
   },
   {
    "from": "theorems",
    "to": "xf",
    "kind": "helps",
    "why": "Referring impedances across the transformer uses Thevenin-style reduction.",
    "src": "assumed"
   },
   {
    "from": "rlc",
    "to": "time-resp",
    "kind": "needs",
    "why": "Second-order control response is the same damped RLC behaviour with different names.",
    "src": "syl"
   },
   {
    "from": "netfn",
    "to": "tf",
    "kind": "needs",
    "why": "Poles and zeros from network functions carry straight over to transfer functions.",
    "src": "syl"
   },
   {
    "from": "twoport",
    "to": "line-models",
    "kind": "needs",
    "why": "A transmission line is a two-port described by ABCD parameters.",
    "src": "syl"
   },
   {
    "from": "three-phase",
    "to": "xf3",
    "kind": "needs",
    "why": "Delta and star connections and line-phase relations come from three-phase circuits.",
    "src": "syl"
   },
   {
    "from": "three-phase",
    "to": "synchronous",
    "kind": "needs",
    "why": "A synchronous generator is a balanced three-phase source.",
    "src": "assumed"
   },
   {
    "from": "three-phase",
    "to": "per-unit",
    "kind": "needs",
    "why": "Per-unit bases are defined with three-phase MVA and line voltage.",
    "src": "assumed"
   },
   {
    "from": "symcomp",
    "to": "short-circuit",
    "kind": "needs",
    "why": "Unbalanced faults are solved with sequence networks.",
    "src": "syl"
   },
   {
    "from": "symcomp",
    "to": "relaying",
    "kind": "helps",
    "why": "Negative- and zero-sequence quantities detect unbalanced faults.",
    "src": "assumed"
   },
   {
    "from": "coupled",
    "to": "xf",
    "kind": "needs",
    "why": "A transformer is two magnetically coupled coils.",
    "src": "assumed"
   },
   {
    "from": "energy-conv",
    "to": "dc-machine",
    "kind": "needs",
    "why": "Torque and emf equations come from energy conversion.",
    "src": "syl"
   },
   {
    "from": "energy-conv",
    "to": "induction",
    "kind": "needs",
    "why": "Torque in the rotating-field machine is derived from energy conversion.",
    "src": "syl"
   },
   {
    "from": "xf",
    "to": "induction",
    "kind": "needs",
    "why": "The induction machine equivalent circuit is a transformer with a rotating secondary.",
    "src": "assumed"
   },
   {
    "from": "xf",
    "to": "xf3",
    "kind": "needs",
    "why": "A three-phase transformer is three single-phase equivalent circuits connected.",
    "src": "assumed"
   },
   {
    "from": "xf",
    "to": "per-unit",
    "kind": "helps",
    "why": "Per-unit values make the transformer ratio disappear.",
    "src": "assumed"
   },
   {
    "from": "synchronous",
    "to": "ps-stability",
    "kind": "needs",
    "why": "The swing equation models the synchronous machine rotor.",
    "src": "syl"
   },
   {
    "from": "per-unit",
    "to": "load-flow",
    "kind": "needs",
    "why": "Load flow is solved in per-unit on one base.",
    "src": "syl"
   },
   {
    "from": "per-unit",
    "to": "short-circuit",
    "kind": "needs",
    "why": "Fault levels are computed in per-unit and converted back.",
    "src": "syl"
   },
   {
    "from": "line-params",
    "to": "line-models",
    "kind": "needs",
    "why": "The models are built from the line's R, L and C.",
    "src": "syl"
   },
   {
    "from": "line-models",
    "to": "ybus",
    "kind": "needs",
    "why": "Ybus is built from the line models.",
    "src": "syl"
   },
   {
    "from": "line-models",
    "to": "ps-stability",
    "kind": "needs",
    "why": "Power transfer between machines depends on the line reactance.",
    "src": "syl"
   },
   {
    "from": "travelling",
    "to": "relaying",
    "kind": "helps",
    "why": "Surge arresters and relay timing rest on fast transient behaviour.",
    "src": "assumed"
   },
   {
    "from": "meters",
    "to": "inst-xf",
    "kind": "helps",
    "why": "Instrument transformers extend the range of the meters.",
    "src": "syl"
   },
   {
    "from": "inst-xf",
    "to": "relaying",
    "kind": "needs",
    "why": "Relays read the system through current and voltage transformers.",
    "src": "assumed"
   },
   {
    "from": "ybus",
    "to": "load-flow",
    "kind": "needs",
    "why": "The load-flow equations are written with Ybus.",
    "src": "syl"
   },
   {
    "from": "ybus",
    "to": "short-circuit",
    "kind": "needs",
    "why": "Fault currents come from Zbus.",
    "src": "syl"
   },
   {
    "from": "load-flow",
    "to": "econ",
    "kind": "helps",
    "why": "Dispatch needs line losses from a load-flow result.",
    "src": "assumed"
   },
   {
    "from": "short-circuit",
    "to": "relaying",
    "kind": "needs",
    "why": "Relay settings are chosen from fault current levels.",
    "src": "slides"
   },
   {
    "from": "ps-stability",
    "to": "lfc",
    "kind": "helps",
    "why": "Frequency deviation follows the same swing dynamics.",
    "src": "assumed"
   },
   {
    "from": "tf",
    "to": "lfc",
    "kind": "helps",
    "why": "LFC is a feedback loop with a governor and turbine transfer function.",
    "src": "assumed"
   },
   {
    "from": "modelling",
    "to": "tf",
    "kind": "needs",
    "why": "The transfer function is derived from the model.",
    "src": "syl"
   },
   {
    "from": "tf",
    "to": "time-resp",
    "kind": "needs",
    "why": "Response is computed from the transfer function.",
    "src": "syl"
   },
   {
    "from": "tf",
    "to": "freq-resp",
    "kind": "needs",
    "why": "The Bode plot is the transfer function with s = j omega.",
    "src": "syl"
   },
   {
    "from": "time-resp",
    "to": "routh",
    "kind": "needs",
    "why": "Stability is the requirement that the response decays.",
    "src": "syl"
   },
   {
    "from": "routh",
    "to": "root-locus",
    "kind": "needs",
    "why": "The locus shows how closed-loop poles cross into instability.",
    "src": "syl"
   },
   {
    "from": "root-locus",
    "to": "compensation",
    "kind": "needs",
    "why": "Compensators are designed by moving the poles.",
    "src": "syl"
   },
   {
    "from": "freq-resp",
    "to": "compensation",
    "kind": "needs",
    "why": "Lag and lead networks are designed on Bode plots.",
    "src": "syl"
   },
   {
    "from": "opamp",
    "to": "compensation",
    "kind": "helps",
    "why": "Analog PID controllers are op-amp circuits.",
    "src": "syl"
   },
   {
    "from": "compensation",
    "to": "drives",
    "kind": "helps",
    "why": "A speed or current loop in a drive is a feedback controller.",
    "src": "assumed"
   },
   {
    "from": "diodes",
    "to": "rectifiers",
    "kind": "needs",
    "why": "Controlled rectifiers are diode rectifiers with the switch timing controlled.",
    "src": "slides"
   },
   {
    "from": "bjt-fet",
    "to": "p-devices",
    "kind": "helps",
    "why": "MOSFET and IGBT behaviour builds on transistor operation.",
    "src": "assumed"
   },
   {
    "from": "boolean",
    "to": "inverters",
    "kind": "helps",
    "why": "PWM generation uses digital logic and comparators.",
    "src": "assumed"
   },
   {
    "from": "p-devices",
    "to": "rectifiers",
    "kind": "needs",
    "why": "Thyristors are the switches in a controlled rectifier.",
    "src": "slides"
   },
   {
    "from": "p-devices",
    "to": "dc-dc",
    "kind": "needs",
    "why": "A converter is built around a power switch.",
    "src": "slides"
   },
   {
    "from": "p-devices",
    "to": "inverters",
    "kind": "needs",
    "why": "An inverter is built from switches.",
    "src": "slides"
   },
   {
    "from": "rectifiers",
    "to": "dc-dc",
    "kind": "helps",
    "why": "Both rely on switching and average-value analysis.",
    "src": "slides"
   },
   {
    "from": "dc-dc",
    "to": "inverters",
    "kind": "helps",
    "why": "An inverter uses the same switching and PWM ideas.",
    "src": "slides"
   },
   {
    "from": "dc-machine",
    "to": "drives",
    "kind": "needs",
    "why": "The DC drive module controls a DC motor's speed and torque.",
    "src": "slides"
   },
   {
    "from": "induction",
    "to": "drives",
    "kind": "needs",
    "why": "V/f control relies on the torque-slip relation.",
    "src": "slides"
   },
   {
    "from": "rectifiers",
    "to": "drives",
    "kind": "needs",
    "why": "A converter-fed DC drive uses a controlled rectifier.",
    "src": "slides"
   }
  ]
 },
 "lessons": [
  {
   "id": "across-a-gap",
   "title": "Power across a gap",
   "question": "How does a phone charge without a wire?",
   "covers": "Coupled coils, mutual inductance",
   "area": "Circuits",
   "courses": [
    "EEC-102",
    "EEC-201"
   ],
   "topics": [
    "coupled"
   ],
   "art": [
    "M14 34a18 5 0 1 0 36 0a18 5 0 1 0 -36 0M14 38a18 5 0 0 0 36 0",
    "M20 12a12 4 0 1 0 24 0a12 4 0 1 0 -24 0M32 30V20M28 23L32 19L36 23"
   ],
   "minutes": 6,
   "order": 30
  },
  {
   "id": "black-box",
   "title": "The box you can't open",
   "question": "How can one battery and one resistor stand in for a whole circuit?",
   "covers": "Thevenin, maximum power, superposition",
   "area": "Circuits",
   "courses": [
    "EEC-201"
   ],
   "topics": [
    "theorems"
   ],
   "art": [
    "M8 6H38V38H8ZM38 14H54M38 30H54",
    "M19 18a4 4 0 1 1 5 4C23 23 23 24 23 26M23 30V31"
   ],
   "minutes": 7,
   "order": 5
  },
  {
   "id": "boxes-in-a-row",
   "title": "Boxes in a row",
   "question": "What happens when one circuit feeds the next?",
   "covers": "Two-ports, network functions, zeros",
   "area": "Circuits",
   "courses": [
    "EEC-201"
   ],
   "topics": [
    "twoport",
    "netfn"
   ],
   "art": [
    "M12 12H28V32H12ZM36 12H52V32H36Z",
    "M4 18H12M4 26H12M28 18H36M28 26H36M52 18H60M52 26H60"
   ],
   "minutes": 7,
   "order": 25
  },
  {
   "id": "bridge-balance",
   "title": "Balancing a bridge",
   "question": "How can a needle at zero tell you a resistor's value?",
   "covers": "Wheatstone bridge",
   "area": "Measurements",
   "courses": [
    "EEC-202"
   ],
   "topics": [
    "bridges"
   ],
   "art": [
    "M32 4L54 22L32 40L10 22Z",
    "M10 22H54M32 15a7 7 0 1 0 .1 0"
   ],
   "minutes": 8,
   "order": 10
  },
  {
   "id": "charging-ringing",
   "title": "Charging and ringing",
   "question": "Why does a circuit take time, and why does it sometimes bounce?",
   "covers": "RC, RLC and resonance",
   "area": "Circuits",
   "courses": [
    "EEC-201"
   ],
   "topics": [
    "rlc"
   ],
   "art": [
    "M6.0 32.0L7.3 29.7L8.6 26.0L9.9 21.8L11.2 17.7L12.5 14.5L13.8 12.3L15.1 11.4L16.4 11.7L17.7 12.9L19.0 14.6L20.3 16.6L21.6 18.4L22.9 19.8L24.2 20.7L25.5 21.0L26.8 20.8L28.1 20.2L29.4 19.4L30.7 18.5L32.0 17.7L33.3 17.1L34.6 16.7L35.9 16.6L37.2 16.7L38.5 17.0L39.8 17.4L41.1 17.8L42.4 18.2L43.7 18.4L45.0 18.6L46.3 18.6L47.6 18.6L48.9 18.4L50.2 18.2L51.5 18.1L52.8 17.9L54.1 17.8L55.4 17.7L56.7 17.7L58.0 17.8",
    "M6 18H58"
   ],
   "minutes": 7,
   "order": 10
  },
  {
   "id": "dc-dc-converters",
   "title": "DC to DC converters",
   "question": "How can a switch that is only on or off give any voltage you like?",
   "covers": "Buck, boost and buck-boost converters",
   "area": "Power electronics",
   "courses": [
    "EEC-303"
   ],
   "topics": [
    "dc-dc"
   ],
   "art": [
    "M4 34H14V12H26V34H36V12H48V34H60",
    "M4 24L14 28L26 18L36 28L48 18L60 26"
   ],
   "minutes": 8,
   "order": 20
  },
  {
   "id": "dc-motor",
   "title": "The motor that pushes back",
   "question": "Why does a motor draw most current when it is standing still?",
   "covers": "DC motor, starting, field weakening",
   "area": "Machines",
   "courses": [
    "EEC-206"
   ],
   "topics": [
    "dc-machine",
    "energy-conv"
   ],
   "art": [
    "M32 38a16 16 0 1 1 .1 0M4 22H16M48 22H60",
    "M26 22H38M34 17L39 22L34 27"
   ],
   "minutes": 7,
   "order": 2
  },
  {
   "id": "distance-relay",
   "title": "The distance relay",
   "question": "How does a relay know where the fault is?",
   "covers": "Distance protection, mho zones",
   "area": "Power systems",
   "courses": [
    "EEC-301"
   ],
   "topics": [
    "relaying"
   ],
   "art": [
    "M32 38a15 15 0 1 1 .1 0",
    "M32 38L42 6M18 38H54"
   ],
   "minutes": 9,
   "order": 30
  },
  {
   "id": "echoes-add-up",
   "title": "Every echo adds up",
   "question": "What is convolution actually doing?",
   "covers": "Convolution, impulse response, averaging",
   "area": "Signals",
   "courses": [
    "EEC-104"
   ],
   "topics": [
    "lti"
   ],
   "art": [
    "M4 38H60M10 38V14C16 26 24 32 34 36M24 38V22M38 38V18",
    "M10 38C10 14 16 24 24 28V12C32 24 36 26 38 28V8C46 24 52 30 60 34"
   ],
   "minutes": 7,
   "order": 5
  },
  {
   "id": "feedback-loop",
   "title": "The feedback loop",
   "question": "Why does turning up the gain make a system ring?",
   "covers": "Poles, gain margin, lead design",
   "area": "Control",
   "courses": [
    "EEC-204",
    "EET-123"
   ],
   "topics": [
    "time-resp",
    "root-locus",
    "freq-resp",
    "compensation"
   ],
   "art": [
    "M4 14H14M24 14H34M50 14H60M34 6H50V22H34ZM19 9a5 5 0 1 0 .1 0",
    "M55 14V36H19V19M16 24L19 19L22 24"
   ],
   "minutes": 8,
   "order": 10
  },
  {
   "id": "fewer-gates",
   "title": "Fewer gates",
   "question": "How can drawing circles around ones save you chips?",
   "covers": "Karnaugh maps",
   "area": "Electronics",
   "courses": [
    "ECE-101"
   ],
   "topics": [
    "boolean"
   ],
   "art": [
    "M14 4H50V40H14ZM26 4V40M38 4V40M14 16H50M14 28H50",
    "M28 7H48V25H28Z"
   ],
   "minutes": 6,
   "order": 3
  },
  {
   "id": "firing-angle",
   "title": "Controlled rectifiers",
   "question": "How does switching on later turn the voltage down?",
   "covers": "Thyristor rectifiers, firing angle",
   "area": "Power electronics",
   "courses": [
    "EEC-303"
   ],
   "topics": [
    "rectifiers",
    "p-devices"
   ],
   "art": [
    "M4 32C10 6 18 6 24 32M34 32C40 6 48 6 54 32M4 32H60",
    "M14 32V12C18 10 21 18 24 32M44 32V12C48 10 51 18 54 32"
   ],
   "minutes": 8,
   "order": 10
  },
  {
   "id": "grid-as-numbers",
   "title": "A grid made of numbers",
   "question": "How does a computer hold a whole power grid?",
   "covers": "Ybus, sparse matrices, Kron reduction",
   "area": "Power systems",
   "courses": [
    "EEC-301",
    "EEC-208"
   ],
   "topics": [
    "ybus"
   ],
   "art": [
    "M12 6H6V38H12M52 6H58V38H52",
    "M16 13h0.1M24 13h0.1M24 21h0.1M16 21h0.1M32 21h0.1M32 29h0.1M40 29h0.1M40 13h0.1M48 29h0.1"
   ],
   "minutes": 6,
   "order": 6.8
  },
  {
   "id": "induction-motor",
   "title": "The motor that must slip",
   "question": "Why can an induction motor never quite keep up?",
   "covers": "Induction motor, torque and slip",
   "area": "Machines",
   "courses": [
    "EEC-206"
   ],
   "topics": [
    "induction"
   ],
   "art": [
    "M6.0 32.8L7.3 32.6L8.6 32.5L9.9 32.4L11.2 32.2L12.5 32.1L13.8 31.9L15.1 31.8L16.4 31.6L17.7 31.4L19.0 31.2L20.3 31.0L21.6 30.8L22.9 30.5L24.2 30.3L25.5 30.0L26.8 29.7L28.1 29.4L29.4 29.1L30.7 28.8L32.0 28.4L33.3 28.1L34.6 27.7L35.9 27.2L37.2 26.8L38.5 26.3L39.8 25.8L41.1 25.3L42.4 24.8L43.7 24.3L45.0 23.8L46.3 23.4L47.6 23.1L48.9 23.0L50.2 23.2L51.5 23.9L52.8 25.3L54.1 27.3L55.4 30.3L56.7 33.9L58.0 37.3",
    "M6 38V6M6 38H58"
   ],
   "minutes": 7,
   "order": 10
  },
  {
   "id": "inverter-pwm",
   "title": "Making AC from DC",
   "question": "How do on-off switches make a smooth sine wave?",
   "covers": "Inverters, sine PWM, harmonics",
   "area": "Power electronics",
   "courses": [
    "EEC-303"
   ],
   "topics": [
    "inverters",
    "drives"
   ],
   "art": [
    "M4 22V10H8V22H12V8H20V22H23V10H28V22H34V36H38V22H42V38H50V22H54V36H60",
    "M4 22C14 2 22 2 32 22S50 42 60 22"
   ],
   "minutes": 8,
   "order": 30
  },
  {
   "id": "laplace-probe",
   "title": "What a pole really is",
   "question": "What does the Laplace transform actually look for?",
   "covers": "Laplace transform, final value",
   "area": "Signals",
   "courses": [
    "EEC-104",
    "MAI-102"
   ],
   "topics": [
    "laplace",
    "odes"
   ],
   "art": [
    "M6 6V38H60M8 10C18 28 34 34 58 35",
    "M34 14L44 24M44 14L34 24"
   ],
   "minutes": 7,
   "order": 25
  },
  {
   "id": "learning-or-memorising",
   "title": "Learning or memorising",
   "question": "Why can a perfect score on old questions mean nothing?",
   "covers": "Overfitting, validation",
   "area": "Machine learning",
   "courses": [
    "EEC-351"
   ],
   "art": [
    "M6.0 22.0L7.3 16.0L8.6 12.6L9.9 12.8L11.2 15.5L12.5 18.5L13.8 19.1L15.1 16.4L16.4 11.5L17.7 6.9L19.0 5.0L20.3 6.9L21.6 11.5L22.9 16.4L24.2 19.1L25.5 18.5L26.8 15.5L28.1 12.8L29.4 12.6L30.7 16.0L32.0 22.0L33.3 28.0L34.6 31.4L35.9 31.2L37.2 28.5L38.5 25.5L39.8 24.9L41.1 27.6L42.4 32.5L43.7 37.1L45.0 39.0L46.3 37.1L47.6 32.5L48.9 27.6L50.2 24.9L51.5 25.5L52.8 28.5L54.1 31.2L55.4 31.4L56.7 28.0L58.0 22.0",
    "M6.0 22.0L7.3 20.3L8.6 18.6L9.9 17.0L11.2 15.5L12.5 14.2L13.8 13.1L15.1 12.2L16.4 11.5L17.7 11.1L19.0 11.0L20.3 11.1L21.6 11.5L22.9 12.2L24.2 13.1L25.5 14.2L26.8 15.5L28.1 17.0L29.4 18.6L30.7 20.3L32.0 22.0L33.3 23.7L34.6 25.4L35.9 27.0L37.2 28.5L38.5 29.8L39.8 30.9L41.1 31.8L42.4 32.5L43.7 32.9L45.0 33.0L46.3 32.9L47.6 32.5L48.9 31.8L50.2 30.9L51.5 29.8L52.8 28.5L54.1 27.0L55.4 25.4L56.7 23.7L58.0 22.0"
   ],
   "minutes": 6,
   "order": 20
  },
  {
   "id": "long-line",
   "title": "Power down a long line",
   "question": "Why can switching on more heaters give everyone less heat?",
   "covers": "Line models, voltage collapse",
   "area": "Power systems",
   "courses": [
    "EEC-208",
    "EEC-301"
   ],
   "topics": [
    "line-models",
    "load-flow"
   ],
   "art": [
    "M16 40L22 8L28 40M12 14H32M40 40L46 8L52 40M36 14H56",
    "M2 10Q8 18 14 14Q28 26 38 14Q50 24 62 16"
   ],
   "minutes": 7,
   "order": 5
  },
  {
   "id": "loops-and-nodes",
   "title": "What goes round, what comes in",
   "question": "Which two rules solve every circuit?",
   "covers": "Kirchhoff's laws, node voltages",
   "area": "Circuits",
   "courses": [
    "EEC-102",
    "EEC-201"
   ],
   "topics": [
    "kvl"
   ],
   "art": [
    "M10 36H54V8H10ZM4 20H16M7 25H13",
    "M22 22a10 8 0 1 1 10 8M27 27L32 30L28 34"
   ],
   "minutes": 6,
   "order": 1
  },
  {
   "id": "matrices",
   "title": "Arrows that refuse to turn",
   "question": "What is an eigenvector, really?",
   "covers": "Eigenvectors, determinants",
   "area": "Maths",
   "courses": [
    "MAI-101"
   ],
   "topics": [
    "matrices"
   ],
   "art": [
    "M10 38L30 12M23 12L30 12L30 19",
    "M10 38L54 14M47 13L54 14L51 20"
   ],
   "minutes": 7,
   "order": 1
  },
  {
   "id": "meter-range",
   "title": "Making a meter read more",
   "question": "How can a tiny meter measure 100 times its limit?",
   "covers": "Shunts, multipliers, loading",
   "area": "Measurements",
   "courses": [
    "EEC-202"
   ],
   "topics": [
    "meters"
   ],
   "art": [
    "M8 34a24 24 0 0 1 48 0M8 34H56",
    "M32 34L46 16"
   ],
   "minutes": 6,
   "order": 20
  },
  {
   "id": "one-equation",
   "title": "One equation, many machines",
   "question": "How do you turn a real thing into a block?",
   "covers": "Modelling, transfer functions, blocks",
   "area": "Control",
   "courses": [
    "EEC-204",
    "EET-123"
   ],
   "topics": [
    "modelling",
    "tf"
   ],
   "art": [
    "M22 12H46V32H22ZM4 22H22M46 22H60",
    "M26 28C32 28 30 17 42 16"
   ],
   "minutes": 8,
   "order": 5
  },
  {
   "id": "one-set-of-numbers",
   "title": "One set of numbers",
   "question": "Why do power engineers say 1.02 instead of 134.6 kV?",
   "covers": "Per-unit system, percent impedance",
   "area": "Power systems",
   "courses": [
    "EEC-208",
    "EEC-301"
   ],
   "topics": [
    "per-unit"
   ],
   "art": [
    "M4 34H20V22H36V10H60",
    "M4 40H60M10 37V43M54 37V43"
   ],
   "minutes": 7,
   "order": 6.5
  },
  {
   "id": "one-way-street",
   "title": "From wall socket to amplifier",
   "question": "How do a few one-way parts turn AC into sound?",
   "covers": "Diodes, rectifiers, transistors",
   "area": "Electronics",
   "courses": [
    "ECE-101"
   ],
   "topics": [
    "diodes",
    "bjt-fet"
   ],
   "art": [
    "M4 22H22M22 10V34L42 22ZM42 10V34M42 22H60",
    "M50 12L58 22L50 32"
   ],
   "minutes": 7,
   "order": 1
  },
  {
   "id": "op-amp",
   "title": "The op-amp see-saw",
   "question": "How can two resistors decide what a chip with a million-fold gain does?",
   "covers": "Op-amp gain and bandwidth",
   "area": "Electronics",
   "courses": [
    "ECE-101"
   ],
   "topics": [
    "opamp"
   ],
   "art": [
    "M20 8V36L46 22Z M46 22H58 M8 15H20 M8 29H20",
    "M14 15V4H52V22"
   ],
   "minutes": 7,
   "order": 10
  },
  {
   "id": "phase-locked-loop",
   "title": "Locking on to a signal",
   "question": "How does a radio follow a station that keeps drifting?",
   "covers": "Phase-locked loop",
   "area": "Communication",
   "courses": [
    "ECC-201"
   ],
   "art": [
    "M4.0 22.0L5.2 18.8L6.3 15.9L7.5 13.7L8.7 12.3L9.8 12.0L11.0 12.8L12.2 14.5L13.3 17.0L14.5 20.0L15.7 23.3L16.8 26.4L18.0 29.1L19.2 31.0L20.3 31.9L21.5 31.8L22.7 30.7L23.8 28.6L25.0 25.8L26.2 22.7L27.3 19.4L28.5 16.4L29.7 14.1L30.8 12.5L32.0 12.0L33.2 12.5L34.3 14.1L35.5 16.4L36.7 19.4L37.8 22.7L39.0 25.8L40.2 28.6L41.3 30.7L42.5 31.8L43.7 31.9L44.8 31.0L46.0 29.1L47.2 26.4L48.3 23.3L49.5 20.0L50.7 17.0L51.8 14.5L53.0 12.8L54.2 12.0L55.3 12.3L56.5 13.7L57.7 15.9L58.8 18.8L60.0 22.0",
    "M4.0 28.4L5.2 25.6L6.3 22.5L7.5 19.2L8.7 16.3L9.8 13.9L11.0 12.5L12.2 12.0L13.3 12.6L14.5 14.2L15.7 16.6L16.8 19.6L18.0 22.9L19.2 26.0L20.3 28.7L21.5 30.8L22.7 31.8L23.8 31.9L25.0 30.9L26.2 28.9L27.3 26.2L28.5 23.1L29.7 19.9L30.8 16.8L32.0 14.4L33.2 12.7L34.3 12.0L35.5 12.4L36.7 13.8L37.8 16.1L39.0 19.0L40.2 22.2L41.3 25.4L42.5 28.2L43.7 30.4L44.8 31.7L46.0 32.0L47.2 31.2L48.3 29.4L49.5 26.8L50.7 23.8L51.8 20.5L53.0 17.4L54.2 14.8L55.3 12.9L56.5 12.1L57.7 12.2L58.8 13.4L60.0 15.6"
   ],
   "minutes": 7,
   "order": 10
  },
  {
   "id": "pid-knobs",
   "title": "The three PID knobs",
   "question": "What does each knob on a controller really do?",
   "covers": "PID control",
   "area": "Control",
   "courses": [
    "EEC-204",
    "EET-123"
   ],
   "topics": [
    "compensation"
   ],
   "art": [
    "M12 30a8 8 0 1 1 .1 0M32 30a8 8 0 1 1 .1 0M52 30a8 8 0 1 1 .1 0",
    "M12 22L7 17M32 22V14.500M52 22L57 17"
   ],
   "minutes": 8,
   "order": 20
  },
  {
   "id": "relay-timing",
   "title": "Relay timing",
   "question": "Which relay trips first?",
   "covers": "IDMT relays, grading",
   "area": "Power systems",
   "courses": [
    "EEC-301"
   ],
   "topics": [
    "relaying"
   ],
   "art": [
    "M6.0 6.0L7.3 9.3L8.6 12.0L9.9 14.2L11.2 16.0L12.5 17.5L13.8 18.9L15.1 20.0L16.4 21.0L17.7 21.9L19.0 22.7L20.3 23.4L21.6 24.0L22.9 24.6L24.2 25.1L25.5 25.6L26.8 26.0L28.1 26.4L29.4 26.8L30.7 27.1L32.0 27.4L33.3 27.7L34.6 28.0L35.9 28.3L37.2 28.5L38.5 28.7L39.8 28.9L41.1 29.1L42.4 29.3L43.7 29.5L45.0 29.7L46.3 29.8L47.6 30.0L48.9 30.1L50.2 30.3L51.5 30.4L52.8 30.5L54.1 30.7L55.4 30.8L56.7 30.9L58.0 31.0",
    "M6.0 18.0L7.3 20.2L8.6 22.0L9.9 23.5L11.2 24.7L12.5 25.7L13.8 26.6L15.1 27.3L16.4 28.0L17.7 28.6L19.0 29.1L20.3 29.6L21.6 30.0L22.9 30.4L24.2 30.7L25.5 31.0L26.8 31.3L28.1 31.6L29.4 31.8L30.7 32.1L32.0 32.3L33.3 32.5L34.6 32.7L35.9 32.8L37.2 33.0L38.5 33.2L39.8 33.3L41.1 33.4L42.4 33.6L43.7 33.7L45.0 33.8L46.3 33.9L47.6 34.0L48.9 34.1L50.2 34.2L51.5 34.3L52.8 34.4L54.1 34.4L55.4 34.5L56.7 34.6L58.0 34.7"
   ],
   "minutes": 8,
   "order": 20
  },
  {
   "id": "rolling-downhill",
   "title": "Rolling downhill",
   "question": "How does a machine find the best answer without seeing the map?",
   "covers": "Gradient descent",
   "area": "Machine learning",
   "courses": [
    "EEC-351"
   ],
   "art": [
    "M6.0 4.0L7.3 7.3L8.6 10.5L9.9 13.4L11.2 16.2L12.5 18.9L13.8 21.3L15.1 23.6L16.4 25.8L17.7 27.7L19.0 29.5L20.3 31.1L21.6 32.6L22.9 33.8L24.2 34.9L25.5 35.9L26.8 36.6L28.1 37.2L29.4 37.7L30.7 37.9L32.0 38.0L33.3 37.9L34.6 37.7L35.9 37.2L37.2 36.6L38.5 35.9L39.8 34.9L41.1 33.8L42.4 32.6L43.7 31.1L45.0 29.5L46.3 27.7L47.6 25.8L48.9 23.6L50.2 21.3L51.5 18.9L52.8 16.2L54.1 13.4L55.4 10.5L56.7 7.3L58.0 4.0",
    "M9 12h.1M17 26h.1M24 34h.1M31 38h.1"
   ],
   "minutes": 6,
   "order": 10
  },
  {
   "id": "rotor-swing",
   "title": "The rotor swing",
   "question": "Will the generator stay in step?",
   "covers": "Swing equation, equal area",
   "area": "Power systems",
   "courses": [
    "EEC-301"
   ],
   "topics": [
    "ps-stability"
   ],
   "art": [
    "M6.0 38.0L7.3 35.6L8.6 33.3L9.9 31.0L11.2 28.7L12.5 26.5L13.8 24.4L15.1 22.3L16.4 20.4L17.7 18.5L19.0 16.8L20.3 15.2L21.6 13.7L22.9 12.4L24.2 11.3L25.5 10.3L26.8 9.5L28.1 8.8L29.4 8.4L30.7 8.1L32.0 8.0L33.3 8.1L34.6 8.4L35.9 8.8L37.2 9.5L38.5 10.3L39.8 11.3L41.1 12.4L42.4 13.7L43.7 15.2L45.0 16.8L46.3 18.5L47.6 20.4L48.9 22.3L50.2 24.4L51.5 26.5L52.8 28.7L54.1 31.0L55.4 33.3L56.7 35.6L58.0 38.0",
    "M6 24H58"
   ],
   "minutes": 8,
   "order": 10
  },
  {
   "id": "rubber-band",
   "title": "Two magnets and a rubber band",
   "question": "What holds every generator in the country in step?",
   "covers": "Synchronous machine, V curves",
   "area": "Machines",
   "courses": [
    "EEC-206"
   ],
   "topics": [
    "synchronous"
   ],
   "art": [
    "M32 40V6M28 12L32 6L36 12M12 22a20 20 0 1 0 40 0",
    "M32 40L50 14M43 16L50 14L50 21M33 10C38 8 44 10 47 16"
   ],
   "minutes": 7,
   "order": 30
  },
  {
   "id": "safe-amps",
   "title": "Measuring 400 amps safely",
   "question": "How can a small meter read a huge current?",
   "covers": "Current transformers, burden, error",
   "area": "Measurements",
   "courses": [
    "EEC-202"
   ],
   "topics": [
    "inst-xf"
   ],
   "art": [
    "M4 22H60M4 18H60",
    "M32 8a14 14 0 1 0 0.1 0M32 14a8 8 0 1 0 0.1 0M46 24H56V38"
   ],
   "minutes": 6,
   "order": 30
  },
  {
   "id": "sampling",
   "title": "Sampling and false waves",
   "question": "Why do wheels spin backwards in films?",
   "covers": "Sampling, aliasing",
   "area": "Signals",
   "courses": [
    "EEC-104",
    "ECC-201"
   ],
   "topics": [
    "fourier-transform"
   ],
   "art": [
    "M4.0 22.0L5.2 17.0L6.3 12.8L7.5 10.0L8.7 9.0L9.8 10.0L11.0 12.8L12.2 17.0L13.3 22.0L14.5 27.0L15.7 31.2L16.8 34.0L18.0 35.0L19.2 34.0L20.3 31.2L21.5 27.0L22.7 22.0L23.8 17.0L25.0 12.8L26.2 10.0L27.3 9.0L28.5 10.0L29.7 12.8L30.8 17.0L32.0 22.0L33.2 27.0L34.3 31.2L35.5 34.0L36.7 35.0L37.8 34.0L39.0 31.2L40.2 27.0L41.3 22.0L42.5 17.0L43.7 12.8L44.8 10.0L46.0 9.0L47.2 10.0L48.3 12.8L49.5 17.0L50.7 22.0L51.8 27.0L53.0 31.2L54.2 34.0L55.3 35.0L56.5 34.0L57.7 31.2L58.8 27.0L60.0 22.0",
    "M4 22h.1M18 35h.1M32 22h.1M46 9h.1M60 22h.1"
   ],
   "minutes": 6,
   "order": 20
  },
  {
   "id": "sharing-the-load",
   "title": "Sharing the load",
   "question": "How do power stations agree without talking to each other?",
   "covers": "Droop, load frequency, dispatch",
   "area": "Power systems",
   "courses": [
    "EEC-301"
   ],
   "topics": [
    "econ",
    "lfc"
   ],
   "art": [
    "M6 8L58 34",
    "M6 36L58 10M32 21h.1"
   ],
   "minutes": 7,
   "order": 8
  },
  {
   "id": "spinning-arrows",
   "title": "Spinning arrows",
   "question": "How can three wires carry power and one carry nothing?",
   "covers": "Phasors, power factor, three-phase",
   "area": "Circuits",
   "courses": [
    "EEC-102",
    "EEC-201"
   ],
   "topics": [
    "phasors",
    "three-phase"
   ],
   "art": [
    "M32 22L52 22M46 18L52 22L46 26",
    "M32 22L22 39M22 32L22 39L28 36M32 22L22 5M28 8L22 5L22 12"
   ],
   "minutes": 7,
   "order": 20
  },
  {
   "id": "three-buses",
   "title": "A town with two roads",
   "question": "Who decides which wire the power takes?",
   "covers": "Load flow, admittance matrix",
   "area": "Power systems",
   "courses": [
    "EEC-301"
   ],
   "topics": [
    "load-flow",
    "short-circuit"
   ],
   "art": [
    "M12 34H52L32 8ZM12 34h.1M52 34h.1M32 8h.1",
    "M22 34H40M36 30L40 34L36 38"
   ],
   "minutes": 7,
   "order": 7
  },
  {
   "id": "three-in-step",
   "title": "Three in step",
   "question": "Why can't you join any two transformers?",
   "covers": "Three-phase transformers, vector groups",
   "area": "Machines",
   "courses": [
    "EEC-206"
   ],
   "topics": [
    "xf3"
   ],
   "art": [
    "M16 22L32 8M16 22L32 36M16 22H4",
    "M40 34L50 10L60 34Z"
   ],
   "minutes": 6,
   "order": 1.5
  },
  {
   "id": "three-tidy-sets",
   "title": "Three tidy sets",
   "question": "How do you solve a fault when the three lines no longer match?",
   "covers": "Symmetrical components, earthing",
   "area": "Power systems",
   "courses": [
    "EEC-201",
    "EEC-301"
   ],
   "topics": [
    "symcomp",
    "short-circuit"
   ],
   "art": [
    "M12 24L12 8M12 24L3 32M12 24L21 32M32 24L32 12M32 24L25 30M32 24L39 30",
    "M49 26L49 12M54 26L54 12M59 26L59 12"
   ],
   "minutes": 7,
   "order": 25
  },
  {
   "id": "too-much-gain",
   "title": "Stable, without solving it",
   "question": "How can one small table tell you if a system will run away?",
   "covers": "Routh stability test",
   "area": "Control",
   "courses": [
    "EEC-204"
   ],
   "topics": [
    "routh"
   ],
   "art": [
    "M8 8H40V38H8ZM8 18H40M8 28H40M20 8V38",
    "M46 32C49 22 51 22 53 28S57 34 60 10"
   ],
   "minutes": 7,
   "order": 15
  },
  {
   "id": "transformer",
   "title": "Two coils and some iron",
   "question": "How can parts that never touch pass on power?",
   "covers": "Turns ratio, saturation, losses",
   "area": "Machines",
   "courses": [
    "EEC-206"
   ],
   "topics": [
    "xf",
    "magnetic-circuits"
   ],
   "art": [
    "M22 6V38M42 6V38M27 6V38M37 6V38",
    "M4 8H16a5 5 0 0 1 0 9a5 5 0 0 1 0 9a5 5 0 0 1 0 9H4M60 8H48a5 5 0 0 0 0 9a5 5 0 0 0 0 9a5 5 0 0 0 0 9H60"
   ],
   "minutes": 7,
   "order": 1
  },
  {
   "id": "uphill-outflow-swirl",
   "title": "Uphill, outflow, swirl",
   "question": "What do grad, div and curl actually measure?",
   "covers": "Gradient, divergence, curl",
   "area": "Maths",
   "courses": [
    "MAI-101"
   ],
   "topics": [
    "vector-calc"
   ],
   "art": [
    "M8 36Q20 34 26 18Q30 8 34 18Q42 34 56 36",
    "M20 30L27 15M27 15L21 18M27 15L29 21"
   ],
   "minutes": 6,
   "order": 20
  },
  {
   "id": "waves-from-sines",
   "title": "Building a wave from sines",
   "question": "How can smooth waves add up to a square one?",
   "covers": "Fourier series, filters",
   "area": "Signals",
   "courses": [
    "EEC-104"
   ],
   "topics": [
    "fourier-series"
   ],
   "art": [
    "M4 32V10H18V34H32V10H46V34H60",
    "M4.0 22.0L5.2 18.4L6.3 15.0L7.5 12.1L8.7 9.9L9.8 8.5L11.0 8.0L12.2 8.5L13.3 9.9L14.5 12.1L15.7 15.0L16.8 18.4L18.0 22.0L19.2 25.6L20.3 29.0L21.5 31.9L22.7 34.1L23.8 35.5L25.0 36.0L26.2 35.5L27.3 34.1L28.5 31.9L29.7 29.0L30.8 25.6L32.0 22.0L33.2 18.4L34.3 15.0L35.5 12.1L36.7 9.9L37.8 8.5L39.0 8.0L40.2 8.5L41.3 9.9L42.5 12.1L43.7 15.0L44.8 18.4L46.0 22.0L47.2 25.6L48.3 29.0L49.5 31.9L50.7 34.1L51.8 35.5L53.0 36.0L54.2 35.5L55.3 34.1L56.5 31.9L57.7 29.0L58.8 25.6L60.0 22.0"
   ],
   "minutes": 6,
   "order": 10
  },
  {
   "id": "why-four-wires",
   "title": "One wire or four?",
   "question": "Why does each phase of a big line have several wires?",
   "covers": "Line inductance, capacitance, bundling",
   "area": "Power systems",
   "courses": [
    "EEC-208"
   ],
   "topics": [
    "line-params"
   ],
   "art": [
    "M32 6L20 40M32 6L44 40M24 28H40M10 14H54",
    "M10 14V20M54 14V20M7 23h0.1M13 23h0.1M7 29h0.1M13 29h0.1M51 23h0.1M57 23h0.1M51 29h0.1M57 29h0.1"
   ],
   "minutes": 6,
   "order": 4
  },
  {
   "id": "wire-echo",
   "title": "Echoes on a wire",
   "question": "Why does a voltage surge bounce back from the end of a line?",
   "covers": "Travelling waves, surge impedance",
   "area": "Power systems",
   "courses": [
    "EEC-208"
   ],
   "topics": [
    "travelling"
   ],
   "art": [
    "M4 34H60M58 10V34",
    "M8 34C14 34 14 14 20 14S26 34 32 34M50 18H38M43 13L38 18L43 23"
   ],
   "minutes": 7,
   "order": 6
  }
 ],
 "kinds": [
  {
   "id": "resonance",
   "title": "Resonant circuit",
   "topic": "rlc",
   "practice": true
  },
  {
   "id": "max_power_transfer",
   "title": "Maximum power transfer",
   "topic": "theorems",
   "practice": true
  },
  {
   "id": "bjt_divider_bias",
   "title": "Transistor bias point",
   "topic": "bjt-fet",
   "practice": true
  },
  {
   "id": "opamp_config",
   "title": "Op-amp circuit",
   "topic": "opamp",
   "practice": true
  },
  {
   "id": "kmap_minimize",
   "title": "Simplify logic (K-map)",
   "topic": "boolean",
   "practice": false
  },
  {
   "id": "fourier_series_std",
   "title": "Fourier series of a wave",
   "topic": "fourier-series",
   "practice": false
  },
  {
   "id": "dt_convolution",
   "title": "Discrete convolution",
   "topic": "lti",
   "practice": false
  },
  {
   "id": "dft_spectrum",
   "title": "Spectrum of samples",
   "topic": "fourier-transform",
   "practice": false
  },
  {
   "id": "sampling_alias",
   "title": "Aliasing",
   "topic": "fourier-transform",
   "practice": true
  },
  {
   "id": "laplace_inverse_pf",
   "title": "Inverse Laplace transform",
   "topic": "laplace",
   "practice": true
  },
  {
   "id": "second_order_specs",
   "title": "Second-order step response",
   "topic": "time-resp",
   "practice": true
  },
  {
   "id": "routh_hurwitz",
   "title": "Routh stability test",
   "topic": "routh",
   "practice": true
  },
  {
   "id": "zn_ultimate",
   "title": "PID tuning from steady swings",
   "topic": "compensation",
   "practice": true
  },
  {
   "id": "zn_reaction_curve",
   "title": "PID tuning from a step",
   "topic": "compensation",
   "practice": true
  },
  {
   "id": "lead_compensator",
   "title": "Lead compensator",
   "topic": "compensation",
   "practice": false
  },
  {
   "id": "lag_compensator",
   "title": "Lag compensator",
   "topic": "compensation",
   "practice": false
  },
  {
   "id": "transformer_oc_sc",
   "title": "Transformer tests",
   "topic": "xf",
   "practice": true
  },
  {
   "id": "induction_torque_slip",
   "title": "Induction motor torque",
   "topic": "induction",
   "practice": true
  },
  {
   "id": "synchronous_regulation",
   "title": "Alternator voltage regulation",
   "topic": "synchronous",
   "practice": true
  },
  {
   "id": "bridge_balance",
   "title": "Balance a bridge",
   "topic": "bridges",
   "practice": true
  },
  {
   "id": "meter_range_extension",
   "title": "Extend a meter's range",
   "topic": "meters",
   "practice": true
  },
  {
   "id": "line_parameters",
   "title": "Line inductance and capacitance",
   "topic": "line-params",
   "practice": true
  },
  {
   "id": "capacitance_geometry",
   "title": "Capacitance of a shape",
   "topic": null,
   "practice": true
  },
  {
   "id": "idmt_relay_time",
   "title": "Relay operating time",
   "topic": "relaying",
   "practice": true
  },
  {
   "id": "idmt_coordination",
   "title": "Coordinate two relays",
   "topic": "relaying",
   "practice": false
  },
  {
   "id": "differential_bias",
   "title": "Differential relay",
   "topic": "relaying",
   "practice": false
  },
  {
   "id": "mho_reach",
   "title": "Distance relay reach",
   "topic": "relaying",
   "practice": true
  },
  {
   "id": "cb_rrrv",
   "title": "Circuit breaker restriking voltage",
   "topic": "relaying",
   "practice": false
  },
  {
   "id": "equal_area_critical",
   "title": "Critical clearing angle",
   "topic": "ps-stability",
   "practice": true
  },
  {
   "id": "lfc_single_area",
   "title": "Frequency after a load change",
   "topic": "lfc",
   "practice": true
  },
  {
   "id": "rectifier_1ph",
   "title": "Single-phase rectifier",
   "topic": "rectifiers",
   "practice": true
  },
  {
   "id": "rectifier_3ph",
   "title": "Three-phase rectifier",
   "topic": "rectifiers",
   "practice": true
  },
  {
   "id": "boost_ccm",
   "title": "Boost converter",
   "topic": "dc-dc",
   "practice": true
  },
  {
   "id": "buck_boost_ccm",
   "title": "Buck-boost converter",
   "topic": "dc-dc",
   "practice": true
  },
  {
   "id": "inverter_six_step",
   "title": "Six-step inverter",
   "topic": "inverters",
   "practice": true
  },
  {
   "id": "spwm_inverter",
   "title": "Sine PWM inverter",
   "topic": "inverters",
   "practice": true
  },
  {
   "id": "divider",
   "title": "Voltage divider",
   "topic": "kvl",
   "practice": true
  },
  {
   "id": "parallel",
   "title": "Two resistors in parallel",
   "topic": "kvl",
   "practice": true
  },
  {
   "id": "node",
   "title": "Voltage at a node",
   "topic": "kvl",
   "practice": true
  },
  {
   "id": "thevenin",
   "title": "Thevenin resistance",
   "topic": "theorems",
   "practice": true
  },
  {
   "id": "rc_charge",
   "title": "A capacitor charging",
   "topic": "rlc",
   "practice": true
  },
  {
   "id": "rlc_damping",
   "title": "Will it ring?",
   "topic": "rlc",
   "practice": true
  },
  {
   "id": "pf_correction",
   "title": "Correct a power factor",
   "topic": "phasors",
   "practice": true
  },
  {
   "id": "three_phase_power",
   "title": "Three-phase power",
   "topic": "three-phase",
   "practice": true
  },
  {
   "id": "diode_average",
   "title": "Bridge rectifier average",
   "topic": "diodes",
   "practice": true
  },
  {
   "id": "eigen",
   "title": "Largest eigenvalue",
   "topic": "matrices",
   "practice": true
  },
  {
   "id": "decibels",
   "title": "Gain in decibels",
   "topic": "freq-resp",
   "practice": true
  },
  {
   "id": "routh_limit",
   "title": "Highest stable gain",
   "topic": "routh",
   "practice": true
  },
  {
   "id": "ss_error",
   "title": "Steady-state error",
   "topic": "time-resp",
   "practice": true
  },
  {
   "id": "refer",
   "title": "Refer a load through a transformer",
   "topic": "xf",
   "practice": true
  },
  {
   "id": "best_load",
   "title": "Load for best efficiency",
   "topic": "xf",
   "practice": true
  },
  {
   "id": "dc_speed",
   "title": "DC motor speed",
   "topic": "dc-machine",
   "practice": true
  },
  {
   "id": "slip",
   "title": "Induction motor speed",
   "topic": "induction",
   "practice": true
  },
  {
   "id": "power_angle",
   "title": "Power of a synchronous machine",
   "topic": "synchronous",
   "practice": true
  },
  {
   "id": "meter_loading",
   "title": "What a voltmeter really reads",
   "topic": "meters",
   "practice": true
  },
  {
   "id": "rebase",
   "title": "Change of base",
   "topic": "per-unit",
   "practice": true
  },
  {
   "id": "fault_current",
   "title": "Three-phase fault current",
   "topic": "short-circuit",
   "practice": true
  },
  {
   "id": "earth_fault",
   "title": "One line to earth",
   "topic": "symcomp",
   "practice": true
  },
  {
   "id": "surge",
   "title": "A surge meets a new line",
   "topic": "travelling",
   "practice": true
  },
  {
   "id": "dispatch",
   "title": "Share a load cheaply",
   "topic": "econ",
   "practice": true
  },
  {
   "id": "divergence",
   "title": "Divergence at a point",
   "topic": "vector-calc",
   "practice": true
  },
  {
   "id": "ode_first",
   "title": "A first-order equation",
   "topic": "odes",
   "practice": true
  },
  {
   "id": "truth_table",
   "title": "Ones in a truth table",
   "topic": "boolean",
   "practice": true
  },
  {
   "id": "sequence_conv",
   "title": "Convolve two short signals",
   "topic": "lti",
   "practice": true
  },
  {
   "id": "square_harmonic",
   "title": "Harmonics of a square wave",
   "topic": "fourier-series",
   "practice": true
  },
  {
   "id": "gap_current",
   "title": "Current for an air gap",
   "topic": "magnetic-circuits",
   "practice": true
  },
  {
   "id": "magnet_pull",
   "title": "Pull of an electromagnet",
   "topic": "energy-conv",
   "practice": true
  },
  {
   "id": "trap_frequency",
   "title": "Where a trap swallows the signal",
   "topic": "netfn",
   "practice": true
  },
  {
   "id": "twoport_input",
   "title": "Input resistance of a two-port",
   "topic": "twoport",
   "practice": true
  },
  {
   "id": "coupled_series",
   "title": "Two coils that help each other",
   "topic": "coupled",
   "practice": true
  },
  {
   "id": "natural_frequency",
   "title": "How fast does it bounce?",
   "topic": "modelling",
   "practice": true
  },
  {
   "id": "closed_loop",
   "title": "Gain with feedback",
   "topic": "tf",
   "practice": true
  },
  {
   "id": "locus_centre",
   "title": "Where the asymptotes meet",
   "topic": "root-locus",
   "practice": true
  },
  {
   "id": "delta_star",
   "title": "Delta to star",
   "topic": "xf3",
   "practice": true
  },
  {
   "id": "ferranti",
   "title": "An unloaded line",
   "topic": "line-models",
   "practice": true
  },
  {
   "id": "ct_burden",
   "title": "Load on a current transformer",
   "topic": "inst-xf",
   "practice": true
  },
  {
   "id": "ybus_diagonal",
   "title": "A number in the Ybus",
   "topic": "ybus",
   "practice": true
  },
  {
   "id": "two_paths",
   "title": "Power on two paths",
   "topic": "load-flow",
   "practice": true
  },
  {
   "id": "switch_loss",
   "title": "Heat in a switch",
   "topic": "p-devices",
   "practice": true
  },
  {
   "id": "vf_drive",
   "title": "Slow a motor down gently",
   "topic": "drives",
   "practice": true
  }
 ]
};
