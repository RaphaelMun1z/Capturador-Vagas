const fonteAgregada = {
	nome: "Todas as fontes",
	url: "http://localhost:3000/api/vagas?remotarPaginas=999",
	caminhoLista: ["docs"],
	tipo: "agregado",
};
let todasAsVagasCache = [];
let vagasFiltradasCache = [];
let paginaAtual = 1;
const vagasPorPagina = 50;
const sitesSelecionados = new Set();
let filtroTitulo = "";
let filtroHabilidades = "";
let ordenacaoAtual = "titulo-az";
window.addEventListener("DOMContentLoaded", () => {
	document.getElementById("btnAtualizar").addEventListener("click", buscarTodasAsFontes);
	buscarTodasAsFontes();
});
async function buscarTodasAsFontes() {
	const mensagem = document.getElementById("mensagem");
	const lista = document.getElementById("lista");
	mensagem.textContent = "Buscando todas as vagas...";
	lista.innerHTML = "";
	try {
		const resposta = await fetch(fonteAgregada.url);
		if (!resposta.ok) throw new Error("Erro HTTP: " + resposta.status);
		const json = await resposta.json();
		const vagas = obterValorPorCaminho(json, fonteAgregada.caminhoLista);
		if (!Array.isArray(vagas)) throw new Error("Formato de resposta inválido");
		todasAsVagasCache = vagas.map((vaga) => normalizarVaga(vaga, {
			nome: vaga._fonteNome || vaga.fonte || "Fonte desconhecida",
			tipo: vaga._fonteTipo || detectarTipoPorFonte(vaga._fonteNome || vaga.fonte),
		}));
		inicializarControles();
		aplicarFiltros();
		const erros = json.fontesComErro?.length ? ` | Fontes com erro: ${json.fontesComErro.join(", ")}` : "";
		mensagem.textContent = `${vagasFiltradasCache.length} vaga(s) exibida(s) de ${todasAsVagasCache.length} carregada(s).${erros}`;
	} catch (erro) {
		console.error("Erro ao buscar vagas", erro);
		mensagem.innerHTML = `<span class="error">Erro ao buscar vagas. Verifique se o backend está rodando em http://localhost:3000.</span>`;
	}
}
function inicializarControles() {
	const fontes = [...new Set(todasAsVagasCache.map((vaga) => vaga.fonte))].sort((a, b) => a.localeCompare(b, "pt-BR"));
	sitesSelecionados.clear();
	fontes.forEach((fonte) => sitesSelecionados.add(fonte));
	let filtro = document.getElementById("filtroSites");
	if (!filtro) {
		filtro = document.createElement("div");
		filtro.id = "filtroSites";
		filtro.className = "filtros";
		document.querySelector(".box").appendChild(filtro);
	}
	filtro.innerHTML = `
		<div class="filtro-grupo">
			<label class="filtro-label" for="campoTitulo">Filtrar por título</label>
			<input id="campoTitulo" class="campo-filtro" type="search" placeholder="Ex.: backend, java, react" value="${escapeHtml(filtroTitulo)}">
		</div>
		<div class="filtro-grupo">
			<label class="filtro-label" for="campoHabilidades">Filtrar por habilidades</label>
			<input id="campoHabilidades" class="campo-filtro" type="search" placeholder="Ex.: spring, python, aws" value="${escapeHtml(filtroHabilidades)}">
		</div>
		<div class="filtro-grupo">
			<label class="filtro-label" for="campoOrdenacao">Ordenar</label>
			<select id="campoOrdenacao" class="campo-filtro">
				<option value="titulo-az" ${ordenacaoAtual === "titulo-az" ? "selected" : ""}>Título A-Z</option>
				<option value="titulo-za" ${ordenacaoAtual === "titulo-za" ? "selected" : ""}>Título Z-A</option>
				<option value="fonte-az" ${ordenacaoAtual === "fonte-az" ? "selected" : ""}>Site A-Z</option>
				<option value="data-recente" ${ordenacaoAtual === "data-recente" ? "selected" : ""}>Mais recentes</option>
			</select>
		</div>
		<div class="filtro-sites">
			<div class="filtro-titulo">Filtrar por site</div>
			<div class="filtro-acoes">
				<button type="button" onclick="selecionarTodosSites()">Selecionar todos</button>
				<button type="button" onclick="limparSites()">Limpar</button>
			</div>
			<div class="filtro-opcoes">
				${fontes.map((fonte) => `
					<label class="filtro-opcao">
						<input type="checkbox" checked value="${escapeHtml(fonte)}" onchange="alternarSiteFiltro(this)">
						<span>${escapeHtml(fonte)}</span>
					</label>
				`).join("")}
			</div>
		</div>
	`;
	document.getElementById("campoTitulo").addEventListener("input", (event) => {
		filtroTitulo = event.target.value.trim().toLowerCase();
		aplicarFiltros();
	});
	document.getElementById("campoHabilidades").addEventListener("input", (event) => {
		filtroHabilidades = event.target.value.trim().toLowerCase();
		aplicarFiltros();
	});
	document.getElementById("campoOrdenacao").addEventListener("change", (event) => {
		ordenacaoAtual = event.target.value;
		aplicarFiltros();
	});
}
function alternarSiteFiltro(input) {
	if (input.checked) sitesSelecionados.add(input.value);
	else sitesSelecionados.delete(input.value);
	aplicarFiltros();
}
function selecionarTodosSites() {
	document.querySelectorAll("#filtroSites input[type='checkbox']").forEach((input) => {
		input.checked = true;
		sitesSelecionados.add(input.value);
	});
	aplicarFiltros();
}
function limparSites() {
	document.querySelectorAll("#filtroSites input[type='checkbox']").forEach((input) => {
		input.checked = false;
		sitesSelecionados.delete(input.value);
	});
	aplicarFiltros();
}
function aplicarFiltros() {
	vagasFiltradasCache = todasAsVagasCache.filter((vaga) => {
		const titulo = String(vaga.titulo || "").toLowerCase();
		const habilidades = (vaga.skills || []).join(" ").toLowerCase();
		const passaTitulo = !filtroTitulo || titulo.includes(filtroTitulo);
		const passaHabilidades = !filtroHabilidades || habilidades.includes(filtroHabilidades);
		return sitesSelecionados.has(vaga.fonte) && !ehVagaSenior(vaga) && passaTitulo && passaHabilidades;
	});
	ordenarVagas();
	paginaAtual = 1;
	renderizarPagina();
	atualizarMensagemFiltro();
}
function ordenarVagas() {
	vagasFiltradasCache.sort((a, b) => {
		if (ordenacaoAtual === "titulo-za") return String(b.titulo).localeCompare(String(a.titulo), "pt-BR");
		if (ordenacaoAtual === "fonte-az") return String(a.fonte).localeCompare(String(b.fonte), "pt-BR") || String(a.titulo).localeCompare(String(b.titulo), "pt-BR");
		if (ordenacaoAtual === "data-recente") return obterDataOrdenacao(b) - obterDataOrdenacao(a);
		return String(a.titulo).localeCompare(String(b.titulo), "pt-BR");
	});
}
function obterDataOrdenacao(vaga) {
	const data = new Date(vaga.dataCriacao);
	return isNaN(data.getTime()) ? 0 : data.getTime();
}
function ehVagaSenior(vaga) {
	const texto = [vaga.titulo, vaga.descricao, vaga.localizacao, vaga.categorias?.join(" "), vaga.skills?.join(" ")].join(" ").toLowerCase();
	const termosSenior = ["senior", "sênior", "sr.", "sr ", "staff", "principal", "lead", "tech lead", "specialist", "especialista", "architect", "arquiteto", "manager", "gerente", "coordinator", "coordenador", "5+ years", "6+ years", "7+ years", "8+ years", "9+ years", "10+ years"];
	return termosSenior.some((termo) => texto.includes(termo));
}
function atualizarMensagemFiltro() {
	const removidas = todasAsVagasCache.length - vagasFiltradasCache.length;
	const mensagem = document.getElementById("mensagem");
	mensagem.textContent = `${vagasFiltradasCache.length} vaga(s) exibida(s) de ${todasAsVagasCache.length} carregada(s). ${removidas} vaga(s) removida(s) por filtros/sênior.`;
}
function renderizarPagina() {
	const inicio = (paginaAtual - 1) * vagasPorPagina;
	const fim = inicio + vagasPorPagina;
	const vagasDaPagina = vagasFiltradasCache.slice(inicio, fim);
	document.getElementById("lista").innerHTML = vagasDaPagina.map(criarCardVaga).join("");
	renderizarPaginacao();
}
function renderizarPaginacao() {
	let paginacao = document.getElementById("paginacao");
	if (!paginacao) {
		paginacao = document.createElement("div");
		paginacao.id = "paginacao";
		paginacao.className = "paginacao";
		document.querySelector(".container").appendChild(paginacao);
	}
	const totalPaginas = Math.ceil(vagasFiltradasCache.length / vagasPorPagina);
	if (totalPaginas <= 1) {
		paginacao.innerHTML = "";
		return;
	}
	const inicio = Math.max(1, paginaAtual - 2);
	const fim = Math.min(totalPaginas, paginaAtual + 2);
	let botoes = "";
	botoes += `<button onclick="irParaPagina(1)" ${paginaAtual === 1 ? "disabled" : ""}>Primeira</button>`;
	botoes += `<button onclick="irParaPagina(${paginaAtual - 1})" ${paginaAtual === 1 ? "disabled" : ""}>Anterior</button>`;
	for (let i = inicio; i <= fim; i++) botoes += `<button class="${i === paginaAtual ? "ativo" : ""}" onclick="irParaPagina(${i})">${i}</button>`;
	botoes += `<button onclick="irParaPagina(${paginaAtual + 1})" ${paginaAtual === totalPaginas ? "disabled" : ""}>Próxima</button>`;
	botoes += `<button onclick="irParaPagina(${totalPaginas})" ${paginaAtual === totalPaginas ? "disabled" : ""}>Última</button>`;
	paginacao.innerHTML = `<div class="paginacao-info">Página ${paginaAtual} de ${totalPaginas}</div><div class="paginacao-botoes">${botoes}</div>`;
}
function irParaPagina(pagina) {
	const totalPaginas = Math.ceil(vagasFiltradasCache.length / vagasPorPagina);
	if (pagina < 1 || pagina > totalPaginas) return;
	paginaAtual = pagina;
	renderizarPagina();
	window.scrollTo({ top: 0, behavior: "smooth" });
}
function detectarTipoPorFonte(fonte) {
	const nome = String(fonte || "").toLowerCase();
	if (nome.includes("x-team")) return "xteam";
	if (nome.includes("programathor")) return "programathor";
	if (nome.includes("remotar")) return "remotar";
	if (nome.includes("onstrider")) return "onstrider";
	if (nome.includes("working")) return "workingnomads";
	return "generico";
}
function obterValorPorCaminho(objeto, caminho) {
	return caminho.reduce((valorAtual, chave) => {
		if (valorAtual && valorAtual[chave] !== undefined) return valorAtual[chave];
		return undefined;
	}, objeto);
}
function normalizarVaga(vaga, fonte) {
	if (fonte.tipo === "programathor") {
		return { id: vaga.id || "Sem ID", fonte: fonte.nome, titulo: vaga.titulo || vaga.title || "Título não informado", aberta: true, localizacao: vaga.localizacao || "Localização não informada", descricao: limparHtml(vaga.descricao || vaga.description || `${vaga.empresa || ""} ${vaga.senioridade || ""} ${vaga.contrato || ""} ${vaga.salario || ""}`), skills: extrairNomes(vaga.skills), categorias: [], dataCriacao: "Não informada", dataAtualizacao: "Não informada", link: vaga.link || "" };
	}
	if (fonte.tipo === "remotar") {
		return { id: vaga.id || "Sem ID", fonte: fonte.nome, titulo: vaga.title || "Título não informado", aberta: true, localizacao: vaga.location || vaga.workplace || vaga.city || "Remoto", descricao: limparHtml(vaga.description || vaga.summary || ""), skills: extrairNomes(vaga.skills || vaga.tags), categorias: extrairNomes(vaga.categories), dataCriacao: formatarData(vaga.created_at || vaga.createdAt), dataAtualizacao: formatarData(vaga.updated_at || vaga.updatedAt), link: vaga.url || vaga.apply_url || vaga.externalUrl || `https://remotar.com.br/job/${vaga.id}` };
	}
	if (fonte.tipo === "onstrider") {
		return { id: vaga.id || "Sem ID", fonte: fonte.nome, titulo: vaga.titulo || "Título não informado", aberta: true, localizacao: vaga.localizacao || "LATAM / Remoto", descricao: limparHtml(`${vaga.empresa || ""} ${vaga.experiencia || ""} ${vaga.contrato || ""}`), skills: extrairNomes(vaga.skills), categorias: [], dataCriacao: "Não informada", dataAtualizacao: "Não informada", link: vaga.link || "" };
	}
	if (fonte.tipo === "workingnomads") {
		return { id: vaga.id || "Sem ID", fonte: fonte.nome, titulo: vaga.title || "Título não informado", aberta: true, localizacao: Array.isArray(vaga.locations) ? vaga.locations.join(", ") : vaga.location || vaga.region || "Remoto", descricao: limparHtml(vaga.description || vaga.excerpt || `${vaga.company || ""} ${vaga.salary_range || ""}`), skills: extrairNomes(vaga.tags || vaga.skills || vaga.category_name), categorias: extrairNomes(vaga.category_name), dataCriacao: formatarData(vaga.pub_date || vaga.publication_date || vaga.created_at), dataAtualizacao: formatarData(vaga.updated_at), link: vaga.apply_url || vaga.url || `https://www.workingnomads.com/jobs/${vaga.slug || vaga.id}` };
	}
	return { id: vaga.id || "Sem ID", fonte: fonte.nome, titulo: vaga.customText5 || vaga.title || vaga.name || vaga.titulo || "Título não informado", aberta: vaga.isOpen !== false, localizacao: vaga.location || vaga.city || vaga.country || vaga.localizacao || "Localização não informada", descricao: limparHtml(vaga.publicDescription || vaga.description || vaga.descricao || ""), skills: extrairNomes(vaga.skills), categorias: extrairNomes(vaga.categories), dataCriacao: formatarData(vaga.dateAdded || vaga.created_at || vaga.createdAt), dataAtualizacao: formatarData(vaga.dateLastModified || vaga.updated_at || vaga.updatedAt), link: vaga.url || vaga.applyUrl || vaga.apply_url || vaga.link || "" };
}
function extrairNomes(campo) {
	if (!campo) return [];
	if (typeof campo === "string") return [campo];
	const lista = Array.isArray(campo) ? campo : campo.data;
	if (!Array.isArray(lista)) return [];
	return lista.map((item) => item.name || item.title || item.label || item).filter(Boolean);
}
function limparHtml(html) {
	const div = document.createElement("div");
	div.innerHTML = html;
	return div.textContent || div.innerText || "";
}
function formatarData(valor) {
	if (!valor) return "Não informada";
	const data = new Date(valor);
	if (isNaN(data.getTime())) return "Não informada";
	return data.toLocaleDateString("pt-BR");
}
function criarCardVaga(vaga) {
	const skills = vaga.skills.map((skill) => `<span class="tag">${escapeHtml(String(skill))}</span>`).join("");
	const categorias = vaga.categorias.map((cat) => `<span class="tag">${escapeHtml(String(cat))}</span>`).join("");
	const descricaoCurta = vaga.descricao.length > 300 ? vaga.descricao.slice(0, 300) + "..." : vaga.descricao;
	return `<div class="card"><span class="source">${escapeHtml(vaga.fonte)}</span><h2>${escapeHtml(vaga.titulo)}</h2><div class="status ${vaga.aberta ? "open" : "closed"}">${vaga.aberta ? "Aberta" : "Fechada"}</div><p class="small"><strong>ID:</strong> ${escapeHtml(String(vaga.id))}</p><p class="small"><strong>Localização:</strong> ${escapeHtml(vaga.localizacao)}</p><p class="small"><strong>Criada em:</strong> ${vaga.dataCriacao}</p><p class="small"><strong>Atualizada em:</strong> ${vaga.dataAtualizacao}</p><div>${categorias}</div><div>${skills}</div><p class="desc">${escapeHtml(descricaoCurta)}</p>${vaga.link ? `<a href="${escapeHtml(vaga.link)}" target="_blank">Abrir vaga</a>` : ""}</div>`;
}
function escapeHtml(texto) {
	return String(texto).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]);
}
