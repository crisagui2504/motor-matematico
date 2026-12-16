import {
  CUSTOM_ELEMENTS_SCHEMA,
  Component,
  ElementRef,
  afterNextRender,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MathfieldElement } from 'mathlive';
import { latexAMathjs } from '../core/latex-a-mathjs';

// Configuración global de MathLive (una sola vez): fuentes locales y sin sonidos.
MathfieldElement.fontsDirectory = 'assets/mathlive-fonts';
MathfieldElement.soundsDirectory = null;

/**
 * Editor de expresiones matemáticas WYSIWYG: se escribe con números y letras
 * del teclado y las estructuras (fracciones, raíces, potencias…) se insertan
 * con los botones de plantilla — la expresión se VE como matemática real
 * (fuente LaTeX) mientras se escribe.
 *
 * Emite la expresión traducida a sintaxis mathjs, que es lo que el backend
 * entiende. Si algo no se puede traducir, emite '' y muestra el error.
 */
@Component({
  selector: 'app-entrada-math',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <div class="plantillas">
      @for (p of plantillas; track p.etiqueta) {
        <button type="button" [title]="p.titulo" (click)="insertar(p.latex)">{{ p.etiqueta }}</button>
      }
    </div>
    <math-field #campo [attr.placeholder]="placeholder()"></math-field>
    @if (interpretacion(); as interp) {
      <p class="interpretacion">Interpretado como: <code>{{ interp }}</code></p>
    }
    @if (errorSintaxis(); as err) {
      <p class="error-sintaxis">⚠ {{ err }}</p>
    }
  `,
  styles: `
    :host { display: grid; gap: 0.45rem; }
    math-field {
      width: 100%;
      min-height: 3.2rem;
      font-size: 1.35rem;
      padding: 0.5rem 0.75rem;
      background: var(--fondo);
      color: var(--texto);
      border: 1px solid var(--borde);
      border-radius: 8px;
      --caret-color: var(--acento);
      --selection-background-color: var(--acento-suave);
      --placeholder-color: var(--texto-suave);
      --contains-highlight-backgound-color: transparent;
    }
    math-field:focus-within { outline: 2px solid var(--acento); outline-offset: -1px; }
    math-field::part(virtual-keyboard-toggle), math-field::part(menu-toggle) { display: none; }
    .plantillas { display: flex; gap: 0.3rem; flex-wrap: wrap; }
    .plantillas button {
      min-width: 2.7rem;
      padding: 0.35rem 0.5rem;
      font-size: 1.02rem;
      font-family: 'Cambria Math', 'STIX Two Math', serif;
    }
    .interpretacion { margin: 0; font-size: 0.8rem; color: var(--texto-suave); }
    .interpretacion code { color: var(--texto-suave); }
    .error-sintaxis { margin: 0; font-size: 0.85rem; color: #ffd97a; }
  `,
})
export class EntradaMath {
  readonly placeholder = input('escribe la expresión…');
  /** Valor inicial en sintaxis mathjs simple (opcional). */
  readonly inicial = input('');
  readonly expresionChange = output<string>();

  private readonly campo = viewChild.required<ElementRef<MathfieldElement>>('campo');
  readonly interpretacion = signal<string | null>(null);
  readonly errorSintaxis = signal<string | null>(null);

  readonly plantillas = [
    { etiqueta: '□⁄□', latex: '\\frac{#@}{#?}', titulo: 'Fracción' },
    { etiqueta: 'x²', latex: '#@^{2}', titulo: 'Al cuadrado' },
    { etiqueta: 'xⁿ', latex: '#@^{#?}', titulo: 'Potencia' },
    { etiqueta: '√', latex: '\\sqrt{#?}', titulo: 'Raíz cuadrada' },
    { etiqueta: 'ⁿ√', latex: '\\sqrt[#?]{#?}', titulo: 'Raíz n-ésima' },
    { etiqueta: 'eˣ', latex: 'e^{#?}', titulo: 'Exponencial' },
    { etiqueta: 'sin', latex: '\\sin\\left(#?\\right)', titulo: 'Seno' },
    { etiqueta: 'cos', latex: '\\cos\\left(#?\\right)', titulo: 'Coseno' },
    { etiqueta: 'tan', latex: '\\tan\\left(#?\\right)', titulo: 'Tangente' },
    { etiqueta: 'ln', latex: '\\ln\\left(#?\\right)', titulo: 'Logaritmo natural' },
    { etiqueta: 'log□', latex: '\\log_{#?}\\left(#?\\right)', titulo: 'Logaritmo con base' },
    { etiqueta: '|x|', latex: '\\left|#?\\right|', titulo: 'Valor absoluto' },
    { etiqueta: 'π', latex: '\\pi', titulo: 'Pi' },
  ];

  constructor() {
    afterNextRender(() => {
      const mf = this.campo().nativeElement;
      mf.mathVirtualKeyboardPolicy = 'manual'; // sin teclado virtual emergente
      mf.smartFence = true;
      if (this.inicial()) {
        mf.value = this.inicial();
        this.traducir(mf);
      }
      mf.addEventListener('input', () => this.traducir(mf));
    });
  }

  insertar(latex: string) {
    const mf = this.campo().nativeElement;
    mf.focus();
    mf.executeCommand(['insert', latex]);
  }

  private traducir(mf: MathfieldElement) {
    const latex = mf.getValue('latex-unstyled') || mf.value;
    if (latex.trim() === '') {
      this.interpretacion.set(null);
      this.errorSintaxis.set(null);
      this.expresionChange.emit('');
      return;
    }
    try {
      const mathjs = latexAMathjs(latex);
      this.interpretacion.set(mathjs);
      this.errorSintaxis.set(null);
      this.expresionChange.emit(mathjs);
    } catch (e) {
      this.interpretacion.set(null);
      this.errorSintaxis.set((e as Error).message);
      this.expresionChange.emit('');
    }
  }
}
