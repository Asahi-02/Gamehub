import React from 'react';
import { X, BookOpen, Home, Gavel, Landmark, KeyRound, Zap, Trophy } from 'lucide-react';

interface Props {
  onClose: () => void;
}

const SECTIONS = [
  {
    icon: Trophy,
    color: 'text-amber-500 bg-amber-500/15',
    title: 'Objetivo & Turno',
    text: 'Role os dados, avance pelo tabuleiro e construa o maior patrimônio líquido (dinheiro + imóveis + construções). Ao tirar dados duplos você joga de novo — mas 3 duplos seguidos levam à Prisão!',
  },
  {
    icon: Home,
    color: 'text-emerald-500 bg-emerald-500/15',
    title: 'Escrituras & Monopólio',
    text: 'Ao comprar um terreno você recebe a Carta de Escritura. Reunindo todas as cores do mesmo grupo você forma um Monopólio: aluguel base dobra (2×) e libera construir de 1 a 4 casas e Hotel (de forma uniforme).',
  },
  {
    icon: Gavel,
    color: 'text-[#7C3AED] dark:text-[#C084FC] bg-violet-500/15',
    title: 'Leilões & Trocas',
    text: 'Se recusar comprar um imóvel disponível, ele pode ir a Leilão ao vivo (timer reinicia a cada lance). Use "Negociar" ou clique na carta de um rival para oferecer dinheiro, imóveis ou cartas de prisão.',
  },
  {
    icon: Landmark,
    color: 'text-sky-500 bg-sky-500/15',
    title: 'Hipoteca & Dívidas',
    text: 'Precisando levantar dinheiro, venda casas (pela metade do valor) ou hipoteque propriedades sem construções (50% do preço). Imóvel hipotecado não cobra aluguel e custa +10% para quitar.',
  },
  {
    icon: KeyRound,
    color: 'text-rose-500 bg-rose-500/15',
    title: 'Prisão',
    text: 'Para sair da Prisão você pode pagar a fiança, usar uma carta "Saia Livre da Prisão" ou tentar tirar dados duplos em até 3 turnos.',
  },
  {
    icon: Zap,
    color: 'text-emerald-600 bg-emerald-500/15',
    title: 'Modo Rápido / Turbo',
    text: 'Começa com imóveis sorteados para cada jogador, limite opcional de tempo ou rodadas e construção acelerada. Ideal para partidas ágeis em call!',
  },
];

export default function QuickGuideModal({ onClose }: Props) {
  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="surface-card w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden animate-card-deal">
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#7C3AED] dark:text-[#C084FC]" />
            <h3 className="font-display font-bold text-xl">Como Jogar — Empório Magnata</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10"
            aria-label="Fechar guia"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.title}
                className="rounded-2xl p-4 bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${s.color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <h4 className="font-display font-bold text-sm">{s.title}</h4>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{s.text}</p>
              </div>
            );
          })}
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-white/10 flex justify-end">
          <button type="button" onClick={onClose} className="btn-primary text-sm px-6">
            Entendi!
          </button>
        </div>
      </div>
    </div>
  );
}
