/* ---------------- arquivos: a cor do emissor e o ícone do formato ----------------
   2.23.0. Cada emissor tem uma família secundária da marca (doc_emissores.familia;
   sem escolha, a da ordem) e cada arquivo um formato (doc_rol.formato, do nome do
   arquivo enviado; sem arquivo, o da série ou o que o subtipo sugere). O ícone é o
   mesmo nas pastas de Arquivos e nos documentos de um trabalho. O template não é
   documento: é vidro fosco, com luz atrás. */
const FAMILIAS_MARCA = [['retina', 'Retina'], ['ion', 'Ion'], ['ritmo', 'Ritmo'], ['nexo', 'Nexo'], ['neuron', 'Neuron'],
  ['plexo', 'Plexo'], ['lumen', 'Lúmen'], ['dendrito', 'Dendrito'], ['impulso', 'Impulso'], ['iris', 'Íris'], ['glia', 'Glia']];
function familiaDoEmissor(prefixo){
  const es = state.emissores || [], i = es.findIndex(e => e.prefixo === prefixo);
  if (i < 0) return 'glia';
  /* vai para um style: só as famílias da marca passam */
  return FAMILIAS_MARCA.some(([k]) => k === es[i].familia) ? es[i].familia : FAMILIAS_MARCA[i % FAMILIAS_MARCA.length][0];
}
/* sobre o primary, o dark da família; Retina e Nexo levam branco (o pareamento da marca) */
const estiloFamilia = f => `--fam-l:var(--${f}-light);--fam-m:var(--${f}-medium);--fam-p:var(--${f}-primary);--fam-d:var(--${f}-dark);--fam-on:${
  ['retina', 'nexo'].includes(f) ? 'var(--medula-light)' : `var(--${f}-dark)`}`;
const FORMATOS = { docx:'DOCX', xlsx:'XLSX', pptx:'PPTX', md:'MD', pdf:'PDF', outro:'ARQ' };
function formatoDe(r){
  const f = r?.formato || r?.serie_formato;
  if (FORMATOS[f]) return f;
  return ['planilha', 'inventario'].includes(r?.subtipo) ? 'xlsx' : 'docx';
}
/* o desenho de dentro da folha, um por formato */
const GLIFO_FORMATO = {
  docx:'<path d="M9 13h14M9 17h14M9 21h10M9 25h12"/>',
  xlsx:'<rect x="8.5" y="12.5" width="15" height="13" rx="1"/><path d="M8.5 17h15M8.5 21.5h15M13.5 12.5v13M18.5 12.5v13"/>',
  pptx:'<rect x="8.5" y="12.5" width="15" height="10" rx="1.2"/><path d="M12 19.5v-2.5M15.5 19.5v-4.5M19 19.5v-3M13 26h6"/>',
  md:'<path d="M8.5 23v-8l3.5 4 3.5-4v8M20.5 15v8M18 20.5l2.5 2.5 2.5-2.5"/>',
  pdf:'<path d="M10 25c2.5-4 4.5-8.5 5-12.5.4 3.6 3 7.5 7 9.5-4.2-.4-8.4.6-12 3z"/>',
  outro:'<circle cx="16" cy="19" r="4.5"/>'
};
/* r: uma linha do rol (ou { formato, natureza, prefixo }); px: a altura */
function iconeArquivo(r, px){
  const f = formatoDe(r), tpl = r?.natureza === 'template';
  return `<span class="arqv${tpl ? ' vidro' : ''}" style="--h:${px || 64}px;${estiloFamilia(familiaDoEmissor(r?.prefixo))}" aria-hidden="true">
    <svg viewBox="0 0 32 40" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path class="folha" d="M5 3.5h15.5L27 10v25.5a1.5 1.5 0 0 1-1.5 1.5h-19A1.5 1.5 0 0 1 5 35.5v-30A2 2 0 0 1 7 3.5z"/>
      <path class="dobra" d="M20.5 3.5V10H27"/>
      <g class="glifo" stroke-width="1.5">${GLIFO_FORMATO[f]}</g>
    </svg><span class="ext">${FORMATOS[f]}</span></span>`;
}
/* Quem administra a documentação: admin, liderança e quem está no grupo do PMO
   (grupos.chave = 'pmo'). É a mesma regra de doc_gestor() no banco —
   aqui só decide que botão aparece. */
function docGestor(){
  if (souAdmin() || tenhoPapel('lideranca')) return true;
  const pmo = (state.grupos || []).find(g => g.chave === 'pmo');
  const eu = state.membros.find(m => m.registro === state.perfil?.registro);
  return !!pmo && gruposEfetivos(eu).has(pmo.nome);
}

/* O Studio (v23). Entra quem está num grupo de acesso ou num grupo
   aprovador (contando subgrupos, como sempre), e admin. É a mesma regra
   de studio_pode_acessar() no banco — aqui só decide o que o menu
   mostra. Sem a migração, a configuração não vem, e só admin vê o
   espaço (a tela explica o que falta). */
function carregarStudioConfig(){
  /* '*': os links das contas (v30) entram sem quebrar o Studio de quem
     ainda não aplicou a migração — pedir a coluna pelo nome, sem ela,
     derrubava a configuração inteira */
  return sb.from('studio_config')
    .select('*')
    .maybeSingle()
    .then(r => { state.studioCfg = r.error ? null : (r.data || null); desenharMenu(); },
          () => { state.studioCfg = null; });
}
/* O link de cada rede da equipe: o que Studio › Configurações › Contas
   guarda (v30) e, sem ele, o que dá para montar pelo usuário. LinkedIn e
   Facebook não têm endereço previsível: só com o link. O Studio mostra o
   resultado como placeholder; o Full mailer monta o rodapé daqui. */
const LINK_REDE = { instagram:'https://www.instagram.com/', youtube:'https://www.youtube.com/@',
                    tiktok:'https://www.tiktok.com/@', x:'https://x.com/' };
function linkDaConta(k, cfg = state.studioCfg){
  const l = String(cfg?.links?.[k] || '').trim();
  if (/^https?:\/\/\S+$/i.test(l)) return l;
  const u = String(cfg?.contas?.[k] || '').trim();
  if (/^https?:\/\/\S+$/i.test(u)) return u;
  if (k === 'site' && /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(u)) return 'https://' + u;
  if (LINK_REDE[k] && /^@?[\w.]+$/.test(u)) return LINK_REDE[k] + u.replace(/^@/, '');
  return '';
}
/* a pessoa logada está (contando subgrupos) em algum destes grupos?
   O Studio e os treinamentos perguntam por aqui */
function estouEmAlgum(ids){
  const eu = state.membros.find(m => m.registro === state.perfil?.registro);
  const meus = gruposEfetivos(eu);
  return (ids || []).some(id => meus.has(grupoPorId(id)?.nome));
}
const podeAprovarStudio = () => souAdmin() || tenhoPapel('lideranca') || estouEmAlgum(state.studioCfg?.grupos_aprovadores);
/* Relações institucionais: só quem está no NRO_RELAC ou no NRO_COORD_OFFICE (o banco confere de novo) */
function podeRI(){
  const meus = gruposEfetivos(state.membros.find(m => m.registro === state.perfil?.registro));
  return meus.has('NRO_RELAC') || meus.has('NRO_COORD_OFFICE');
}
const podeStudio = () => podeAprovarStudio() || estouEmAlgum(state.studioCfg?.grupos_acesso);

/* Os treinamentos (v24). Todo mundo faz; gere quem é admin, do Depto.
   de Pessoal, da liderança ou de um dos grupos gestores (contando subgrupos). É a
   mesma regra de treinamento_gestor() no banco — aqui só decide o que
   o menu e os botões mostram. */
function carregarTreinamentoConfig(){
  return sb.from('treinamento_config').select('grupos_gestores,nota_minima').maybeSingle()
    .then(r => { state.treCfg = r.error ? null : (r.data || null); desenharMenu(); },
          () => { state.treCfg = null; });
}
const gereTreinamentos = () => podeGerir() || estouEmAlgum(state.treCfg?.grupos_gestores);

/* ---------------- o Pokémon de cada projeto ----------------
   Cada projeto tem um Pokémon, escolhido na criação. A lista é por
   família (a linha evolutiva): "tipo:n Nome>n Nome/n Nome", em que ">"
   separa os estágios e "/" as formas de um mesmo estágio (a Eevee tem
   oito). O número é o da Pokédex nacional; a arte vem do repositório
   público da PokeAPI. O tipo dá a cor do fundo.
   O Pokémon mora em projetos.logo_semente como "pkm:<número>". Projeto
   de antes, com semente de texto, ganha um Pokémon sorteado pela
   semente, sempre o mesmo, até alguém escolher. */
const POKEMON_FAMILIAS = `
planta:1 Bulbasaur>2 Ivysaur>3 Venusaur
fogo:4 Charmander>5 Charmeleon>6 Charizard
agua:7 Squirtle>8 Wartortle>9 Blastoise
inseto:10 Caterpie>11 Metapod>12 Butterfree
inseto:13 Weedle>14 Kakuna>15 Beedrill
voador:16 Pidgey>17 Pidgeotto>18 Pidgeot
normal:19 Rattata>20 Raticate
voador:21 Spearow>22 Fearow
veneno:23 Ekans>24 Arbok
eletrico:172 Pichu>25 Pikachu>26 Raichu
terra:27 Sandshrew>28 Sandslash
veneno:29 Nidoran F>30 Nidorina>31 Nidoqueen
veneno:32 Nidoran M>33 Nidorino>34 Nidoking
fada:173 Cleffa>35 Clefairy>36 Clefable
fogo:37 Vulpix>38 Ninetales
fada:174 Igglybuff>39 Jigglypuff>40 Wigglytuff
veneno:41 Zubat>42 Golbat>169 Crobat
planta:43 Oddish>44 Gloom>45 Vileplume/182 Bellossom
inseto:46 Paras>47 Parasect
inseto:48 Venonat>49 Venomoth
terra:50 Diglett>51 Dugtrio
normal:52 Meowth>53 Persian
agua:54 Psyduck>55 Golduck
lutador:56 Mankey>57 Primeape>979 Annihilape
fogo:58 Growlithe>59 Arcanine
agua:60 Poliwag>61 Poliwhirl>62 Poliwrath/186 Politoed
psiquico:63 Abra>64 Kadabra>65 Alakazam
lutador:66 Machop>67 Machoke>68 Machamp
planta:69 Bellsprout>70 Weepinbell>71 Victreebel
agua:72 Tentacool>73 Tentacruel
pedra:74 Geodude>75 Graveler>76 Golem
fogo:77 Ponyta>78 Rapidash
agua:79 Slowpoke>80 Slowbro/199 Slowking
eletrico:81 Magnemite>82 Magneton>462 Magnezone
normal:83 Farfetch'd
normal:84 Doduo>85 Dodrio
agua:86 Seel>87 Dewgong
veneno:88 Grimer>89 Muk
agua:90 Shellder>91 Cloyster
fantasma:92 Gastly>93 Haunter>94 Gengar
pedra:95 Onix>208 Steelix
psiquico:96 Drowzee>97 Hypno
agua:98 Krabby>99 Kingler
eletrico:100 Voltorb>101 Electrode
planta:102 Exeggcute>103 Exeggutor
terra:104 Cubone>105 Marowak
lutador:236 Tyrogue>106 Hitmonlee/107 Hitmonchan/237 Hitmontop
normal:108 Lickitung>463 Lickilicky
veneno:109 Koffing>110 Weezing
terra:111 Rhyhorn>112 Rhydon>464 Rhyperior
normal:440 Happiny>113 Chansey>242 Blissey
planta:114 Tangela>465 Tangrowth
normal:115 Kangaskhan
agua:116 Horsea>117 Seadra>230 Kingdra
agua:118 Goldeen>119 Seaking
agua:120 Staryu>121 Starmie
psiquico:439 Mime Jr.>122 Mr. Mime
inseto:123 Scyther>212 Scizor
gelo:238 Smoochum>124 Jynx
eletrico:239 Elekid>125 Electabuzz>466 Electivire
fogo:240 Magby>126 Magmar>467 Magmortar
inseto:127 Pinsir
normal:128 Tauros
agua:129 Magikarp>130 Gyarados
agua:131 Lapras
normal:132 Ditto
normal:133 Eevee>134 Vaporeon/135 Jolteon/136 Flareon/196 Espeon/197 Umbreon/470 Leafeon/471 Glaceon/700 Sylveon
normal:137 Porygon>233 Porygon2>474 Porygon-Z
pedra:138 Omanyte>139 Omastar
pedra:140 Kabuto>141 Kabutops
pedra:142 Aerodactyl
normal:446 Munchlax>143 Snorlax
gelo:144 Articuno
eletrico:145 Zapdos
fogo:146 Moltres
dragao:147 Dratini>148 Dragonair>149 Dragonite
psiquico:150 Mewtwo
psiquico:151 Mew
planta:152 Chikorita>153 Bayleef>154 Meganium
fogo:155 Cyndaquil>156 Quilava>157 Typhlosion
agua:158 Totodile>159 Croconaw>160 Feraligatr
fada:175 Togepi>176 Togetic>468 Togekiss
eletrico:179 Mareep>180 Flaaffy>181 Ampharos
agua:298 Azurill>183 Marill>184 Azumarill
sombrio:215 Sneasel>461 Weavile
pedra:246 Larvitar>247 Pupitar>248 Tyranitar
psiquico:249 Lugia
fogo:250 Ho-Oh
psiquico:251 Celebi
planta:252 Treecko>253 Grovyle>254 Sceptile
fogo:255 Torchic>256 Combusken>257 Blaziken
agua:258 Mudkip>259 Marshtomp>260 Swampert
psiquico:280 Ralts>281 Kirlia>282 Gardevoir/475 Gallade
normal:287 Slakoth>288 Vigoroth>289 Slaking
agua:349 Feebas>350 Milotic
dragao:371 Bagon>372 Shelgon>373 Salamence
aco:374 Beldum>375 Metang>376 Metagross
dragao:384 Rayquaza
aco:385 Jirachi
planta:387 Turtwig>388 Grotle>389 Torterra
fogo:390 Chimchar>391 Monferno>392 Infernape
agua:393 Piplup>394 Prinplup>395 Empoleon
eletrico:403 Shinx>404 Luxio>405 Luxray
dragao:443 Gible>444 Gabite>445 Garchomp
lutador:447 Riolu>448 Lucario
eletrico:479 Rotom
planta:495 Snivy>496 Servine>497 Serperior
fogo:498 Tepig>499 Pignite>500 Emboar
agua:501 Oshawott>502 Dewott>503 Samurott
sombrio:570 Zorua>571 Zoroark
fantasma:607 Litwick>608 Lampent>609 Chandelure
dragao:610 Axew>611 Fraxure>612 Haxorus
sombrio:633 Deino>634 Zweilous>635 Hydreigon
planta:650 Chespin>651 Quilladin>652 Chesnaught
fogo:653 Fennekin>654 Braixen>655 Delphox
agua:656 Froakie>657 Frogadier>658 Greninja
dragao:704 Goomy>705 Sliggoo>706 Goodra
planta:722 Rowlet>723 Dartrix>724 Decidueye
fogo:725 Litten>726 Torracat>727 Incineroar
agua:728 Popplio>729 Brionne>730 Primarina
fantasma:778 Mimikyu
dragao:782 Jangmo-o>783 Hakamo-o>784 Kommo-o
planta:810 Grookey>811 Thwackey>812 Rillaboom
fogo:813 Scorbunny>814 Raboot>815 Cinderace
agua:816 Sobble>817 Drizzile>818 Inteleon
dragao:885 Dreepy>886 Drakloak>887 Dragapult
planta:906 Sprigatito>907 Floragato>908 Meowscarada
fogo:909 Fuecoco>910 Crocalor>911 Skeledirge
agua:912 Quaxly>913 Quaxwell>914 Quaquaval
eletrico:921 Pawmi>922 Pawmo>923 Pawmot
fogo:935 Charcadet>936 Armarouge/937 Ceruledge
dragao:996 Frigibax>997 Arctibax>998 Baxcalibur`;
const TIPOS_POKEMON = { normal:'Normal', fogo:'Fogo', agua:'Água', planta:'Planta', eletrico:'Elétrico',
  gelo:'Gelo', lutador:'Lutador', veneno:'Venenoso', terra:'Terra', voador:'Voador', psiquico:'Psíquico',
  inseto:'Inseto', pedra:'Pedra', fantasma:'Fantasma', dragao:'Dragão', sombrio:'Sombrio', aco:'Aço', fada:'Fada' };
const POKEMON = (() => {
  const familias = [], porId = new Map();
  POKEMON_FAMILIAS.trim().split('\n').forEach((linha, f) => {
    const [tipo, resto] = linha.split(/:(.*)/s);
    const estagios = resto.split('>').map((est, e) => est.split('/').map(x => {
      const [, n, nome] = x.trim().match(/^(\d+) (.+)$/);
      const pk = { id:+n, nome, tipo, familia:f, estagio:e };
      porId.set(pk.id, pk); return pk.id;
    }));
    familias.push({ tipo, estagios });
  });
  return { familias, porId, basicos: familias.map(f => f.estagios[0][0]) };
})();
const PKM_ARTE   = n => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${n}.png`;
const PKM_SPRITE = n => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${n}.png`;
/* A semente vira o número: "pkm:25" é o Pikachu; texto é sorteado, sempre
   igual para a mesma semente, entre os primeiros estágios. */
function pokemonDaSemente(semente){
  const m = String(semente || '').match(/^pkm:(\d+)$/);
  if (m && POKEMON.porId.has(+m[1])) return +m[1];
  let h = 2166136261;                                    /* FNV-1a */
  for (const c of String(semente || '?')){ h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return POKEMON.basicos[(h >>> 0) % POKEMON.basicos.length];
}
const pokemonDe = semente => POKEMON.porId.get(pokemonDaSemente(semente));
function logoProjeto(semente, px, rotulo){
  const pk = pokemonDe(semente);
  const arte = px <= 28 ? PKM_SPRITE(pk.id) : PKM_ARTE(pk.id);
  return `<span class="logo-pj pkm t-${pk.tipo}${px <= 28 ? ' mini' : ''}" style="--px:${px}px" role="img"
    aria-label="${esc((rotulo ? rotulo + ': ' : '') + pk.nome)}" title="${esc(pk.nome)}" data-ini="${esc(pk.nome.slice(0, 2))}"
    data-pkm="${pk.id}"><img src="${arte}" alt="" loading="lazy" decoding="async"
    onerror="this.parentNode.classList.add('sem-arte');this.remove()"></span>`;
}

