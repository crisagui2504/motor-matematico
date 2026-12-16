import { Directive, ElementRef, effect, inject, input } from '@angular/core';
import katex from 'katex';

/** Renderiza una cadena LaTeX dentro del elemento usando KaTeX. */
@Directive({ selector: '[appTex]' })
export class TexDirective {
  readonly appTex = input.required<string>();
  private readonly el = inject(ElementRef<HTMLElement>);

  constructor() {
    effect(() => {
      const tex = this.appTex();
      try {
        katex.render(tex, this.el.nativeElement, { throwOnError: false, displayMode: true });
      } catch {
        this.el.nativeElement.textContent = tex;
      }
    });
  }
}
