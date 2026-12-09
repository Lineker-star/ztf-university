'use client';
import { useL } from '@/lib/i18n/useL';
import Link from 'next/link';
import { ExternalLink, Leaf, Heart, Cpu, Users, Radio, BarChart3, Smartphone, Database, Stethoscope, Scale } from 'lucide-react';

import type { Innovation, ResearchArea, ResearchProject } from '@/data/research';

const ICONS: Record<string, { Icon: typeof Leaf; color: string }> = {
  leaf: { Icon: Leaf, color: 'bg-green-50 text-green-600' },
  heart: { Icon: Heart, color: 'bg-red-50 text-red-600' },
  cpu: { Icon: Cpu, color: 'bg-orange-50 text-orange-600' },
  scale: { Icon: Scale, color: 'bg-indigo-50 text-indigo-600' },
  radio: { Icon: Radio, color: 'bg-purple-50 text-purple-600' },
  barchart3: { Icon: BarChart3, color: 'bg-teal-50 text-teal-600' },
  smartphone: { Icon: Smartphone, color: 'bg-green-50 text-green-600' },
  database: { Icon: Database, color: 'bg-purple-50 text-purple-600' },
  stethoscope: { Icon: Stethoscope, color: 'bg-red-50 text-red-600' },
  users: { Icon: Users, color: 'bg-blue-50 text-blue-600' },
};
const iconOf = (k: string) => ICONS[k] || ICONS.leaf;

export default function ResearchPageClient({ locale, areas, innovations, projects }: {
  locale: string; areas: ResearchArea[]; innovations: Innovation[]; projects: ResearchProject[];
}) {
  const isFr = locale === 'fr';
  const L = useL();

  return (
    <>
      {/* WCS PARTNERSHIP BANNER */}
      <section className="py-12 bg-[#C9A84C]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-[#0A1628]/70 mb-2">
            {L('Academic Partnership', 'Partenariat Académique')}
          </p>
          <h2 className="text-2xl md:text-3xl font-bold text-[#0A1628] font-heading mb-4">
            {L('In Partnership with World Conquest Science (WCS)', 'En partenariat avec World Conquest Science (WCS)')}
          </h2>
          <p className="text-[#0A1628]/80 text-sm md:text-base leading-relaxed mb-6 max-w-3xl mx-auto">
            {L("ZTF University Institute is academically affiliated with World Conquest Science — a scientific research organisation founded in the legacy of Prof. Zacharias Tanee Fomum. WCS advances scientific research using tropical medicinal plants of Cameroon to develop natural medicines for the world.", "L'Institut Universitaire ZTF est affilié académiquement à World Conquest Science — une organisation de recherche scientifique fondée dans l'héritage du Prof. Zacharias Tanee Fomum. WCS fait progresser la recherche scientifique en utilisant les plantes médicinales tropicales du Cameroun pour développer des médicaments naturels pour le monde.")}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <a href="https://wcscience.site" target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-[#0A1628] text-white font-bold px-6 py-3 rounded-xl hover:bg-[#162845] transition text-sm">
              {L('Visit WCS Website', 'Visiter le site WCS')} <ExternalLink className="w-4 h-4" />
            </a>
            <a href="https://wcscience.site/innovations" target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-2 border-2 border-[#0A1628] text-[#0A1628] font-bold px-6 py-3 rounded-xl hover:bg-[#0A1628]/10 transition text-sm">
              {L('View All Innovations', 'Voir toutes les Innovations')} <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* ZTF RESEARCH CENTER */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-block bg-[#C9A84C]/10 text-[#A8893E] text-xs font-bold px-4 py-1 rounded-full mb-4 uppercase tracking-wider">
                Koumé, Bertoua, Cameroon
              </div>
              <h2 className="text-3xl font-bold text-[#0A1628] font-heading mb-4">
                {L('ZTF Research Center', 'Centre de Recherche ZTF')}
              </h2>
              <p className="text-gray-600 leading-relaxed mb-6">
                {L("The ZTF Research Center, located in Koumé, Bertoua, Cameroon, is the scientific research hub of the ZTF Foundation. Under the direction of Prof. Dieudonnée Njamen — a direct mentee of Prof. Zacharias Tanee Fomum — the center focuses on the isolation and characterization of bioactive compounds from Cameroonian medicinal plants.", "Le Centre de Recherche ZTF, situé à Koumé, Bertoua, est le centre de recherche scientifique de la Fondation ZTF. Sous la direction du Prof. Dieudonnée Njamen — un disciple direct du Prof. Zacharias Tanee Fomum — le centre se concentre sur l'isolement et la caractérisation des composés bioactifs des plantes médicinales camerounaises.")}
              </p>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { icon: '🌿', en: 'Phytochemistry & Natural Products', fr: 'Phytochimie & Produits Naturels' },
                  { icon: '💊', en: 'Drug Development from Medicinal Plants', fr: 'Développement de Médicaments' },
                  { icon: '🔬', en: 'Bioactive Compound Isolation', fr: "Isolement de Composés Bioactifs" },
                  { icon: '🦠', en: 'Tropical Disease Research', fr: 'Recherche sur les Maladies Tropicales' },
                ].map(item => (
                  <div key={item.en} className="bg-gray-50 rounded-xl p-4 text-sm">
                    <span className="text-xl block mb-1">{item.icon}</span>
                    <span className="font-semibold text-[#0A1628] text-xs">{L(item.en, item.fr)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-[#0A1628] rounded-2xl p-8 text-white">
              <h3 className="text-xl font-bold font-heading text-[#C9A84C] mb-4">
                {L("Founder's Research Legacy", "L'Héritage du Fondateur")}
              </h3>
              <p className="text-gray-300 text-sm leading-relaxed mb-4">
                {L("Prof. Zacharias Tanee Fomum (1945–2009) supervised over 100 doctoral theses and co-authored 160+ publications in leading international scientific journals. In 2004, his chemistry department ranked 2nd among all African scientific research centres.", "Prof. Zacharias Tanee Fomum (1945–2009) a supervisé plus de 100 thèses de doctorat et co-signé plus de 160 publications dans des revues scientifiques internationales. En 2004, son département de chimie a été classé 2e parmi tous les centres de recherche africains.")}
              </p>
              <div className="grid grid-cols-3 gap-3 mt-4">
                {[{ v: '160+', l: L('Publications', 'Publications') }, { v: '100+', l: L('Theses', 'Thèses') }, { v: '2nd', l: L('In Africa', 'Afrique') }].map(s => (
                  <div key={s.v} className="bg-white/10 rounded-xl p-3 text-center">
                    <div className="text-[#C9A84C] font-bold text-lg font-heading">{s.v}</div>
                    <div className="text-gray-400 text-xs">{s.l}</div>
                  </div>
                ))}
              </div>
              <blockquote className="border-l-4 border-[#C9A84C] pl-4 italic text-gray-300 text-sm mt-5">
                &ldquo;God deserves nothing but the best from His children.&rdquo;
                <footer className="text-[#C9A84C] text-xs mt-1 not-italic">— Prof. Z. T. Fomum</footer>
              </blockquote>
            </div>
          </div>
        </div>
      </section>

      {/* WCS INNOVATIONS / PRODUCTS */}
      <section className="py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold text-[#0A1628] font-heading mb-2">
              {L('Research Products & Innovations', 'Produits de Recherche & Innovations')}
            </h2>
            <p className="text-gray-500 text-sm max-w-2xl mx-auto">
              {L('Medicines and compounds developed from scientific research at the ZTF Research Center', 'Médicaments et composés développés à partir de la recherche scientifique du Centre de Recherche ZTF')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mb-8">
            {innovations.map(prod => (
              <div key={prod.name} className="bg-white rounded-2xl border-s-4 border-[#C9A84C] shadow-sm hover:shadow-lg transition-all p-5 flex flex-col">
                <div className="flex items-start justify-between mb-2">
                  <h3 className="font-bold text-[#0A1628] font-heading text-xl">{prod.name}</h3>
                  <span className="text-xs bg-green-100 text-green-700 font-bold px-2 py-0.5 rounded-full flex-shrink-0 ml-2">
                    {L('Available', 'Disponible')}
                  </span>
                </div>
                <p className="text-[#C9A84C] font-semibold text-sm mb-3">
                  {isFr ? prod.subtitle_fr : prod.subtitle_en}
                </p>
                <p className="text-gray-500 text-sm leading-relaxed flex-1 mb-4">
                  {isFr ? prod.desc_fr : prod.desc_en}
                </p>
                <a href={prod.href} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#0A1628] font-bold text-sm hover:text-[#C9A84C] transition mt-auto">
                  {L('Learn More', 'En savoir plus')} <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            ))}
          </div>

          <div className="text-center">
            <a href="https://wcscience.site/innovations" target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-[#0A1628] text-white font-bold px-8 py-3 rounded-xl hover:bg-[#C9A84C] hover:text-[#0A1628] transition">
              {L('View All WCS Innovations', 'Voir toutes les Innovations WCS')} <ExternalLink className="w-5 h-5" />
            </a>
          </div>
        </div>
      </section>

      {/* RESEARCH AREAS */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-[#0A1628] font-heading mb-8 text-center">
            {L('Research Areas', 'Domaines de Recherche')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {areas.map(area => {
              const { Icon, color } = iconOf(area.icon);
              return (
                <div key={area.title_en} className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all">
                  <div className={`w-12 h-12 ${color} rounded-xl flex items-center justify-center mb-4`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="font-bold text-[#0A1628] font-heading mb-2">{isFr ? area.title_fr : area.title_en}</h3>
                  <p className="text-gray-500 text-sm">{isFr ? area.desc_fr : area.desc_en}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* INNOVATION PROJECTS */}
      <section className="py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-[#0A1628] font-heading mb-8 text-center">
            {L('Innovation Projects', "Projets d'Innovation")}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {projects.map(proj => {
              const { Icon, color } = iconOf(proj.icon);
              return (
                <div key={proj.title_en} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex gap-4">
                  <div className={`w-12 h-12 ${color} rounded-xl flex items-center justify-center flex-shrink-0`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex flex-wrap gap-2 mb-1">
                      <h3 className="font-bold text-[#0A1628] font-heading text-sm">{isFr ? proj.title_fr : proj.title_en}</h3>
                    </div>
                    <div className="flex gap-2 mb-2">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${proj.active ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>{isFr ? proj.status_fr : proj.status_en}</span>
                      <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{isFr ? proj.team_fr : proj.team_en}</span>
                    </div>
                    <p className="text-gray-500 text-sm">{isFr ? proj.desc_fr : proj.desc_en}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* COLLABORATE CTA */}
      <section className="py-16 bg-[#0A1628]">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h2 className="text-3xl font-bold text-white font-heading mb-4">
            {L('Collaborate with Us', 'Collaborez avec Nous')}
          </h2>
          <p className="text-gray-300 mb-8 max-w-2xl mx-auto">
            {L("Are you a researcher, institution, or organization interested in collaborating with ZTF University Institute or World Conquest Science?", "Vous êtes chercheur, institution ou organisation souhaitant collaborer avec l'Institut Universitaire ZTF ou World Conquest Science?")}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href={`/${locale}/contact`}
              className="inline-flex items-center gap-2 bg-[#C9A84C] text-[#0A1628] font-bold px-8 py-3 rounded-xl hover:bg-[#E8C96A] transition">
              {L('Contact Us', 'Nous Contacter')}
            </Link>
            <a href="https://wcscience.site" target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-2 border border-white/30 text-white font-bold px-8 py-3 rounded-xl hover:bg-white/10 transition">
              {L('Join WCS', 'Rejoindre WCS')} <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
