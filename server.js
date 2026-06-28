const express = require("express");
const cors = require("cors");
const cheerio = require("cheerio");
const app = express();
const PORT = 3000;
const cache = new Map();
app.use(cors({ origin: "*" }));
app.use(express.json());
function getCache(chave) {
	const item = cache.get(chave);
	if (!item) return null;
	if (Date.now() > item.expiraEm) {
		cache.delete(chave);
		return null;
	}
	return item.dados;
}
function setCache(chave, dados, minutos = 10) {
	cache.set(chave, { dados, expiraEm: Date.now() + minutos * 60 * 1000 });
}
async function fetchComTimeout(url, opcoes = {}, timeout = 20000) {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeout);
	try {
		return await fetch(url, { ...opcoes, signal: controller.signal });
	} finally {
		clearTimeout(timer);
	}
}
async function buscarXTeam() {
	const cacheKey = "xteam";
	const cacheDados = getCache(cacheKey);
	if (cacheDados) return cacheDados;
	const url = "https://jobs-bh.x-team.com/bh-api-handler?method=searchJobs";
	const resposta = await fetchComTimeout(url, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" } });
	if (!resposta.ok) throw new Error("Erro ao buscar X-Team");
	const json = await resposta.json();
	const docs = Array.isArray(json.data?.data) ? json.data.data : [];
	const resultado = { docs };
	setCache(cacheKey, resultado, 10);
	return resultado;
}
async function buscarProgramathor(page = 2) {
	const cacheKey = `programathor-page-${page}`;
	const cacheDados = getCache(cacheKey);
	if (cacheDados) return cacheDados;
	const url = `https://programathor.com.br/jobs/page/${page}`;
	const resposta = await fetchComTimeout(url, { headers: { "User-Agent": "Mozilla/5.0", Accept: "text/html" } });
	if (!resposta.ok) throw new Error("Erro ao buscar Programathor");
	const html = await resposta.text();
	const $ = cheerio.load(html);
	const docs = [];
	$(".cell-list").each((index, element) => {
		const card = $(element);
		const linkRelativo = card.find("a").attr("href") || "";
		const titulo = card.find(".cell-list-content h3").text().trim();
		const info = card.find(".cell-list-content-icon span").map((i, el) => $(el).text().trim()).get();
		const skills = card.find(".tag-list").map((i, el) => $(el).text().trim()).get();
		if (titulo) {
			docs.push({
				id: linkRelativo.split("/jobs/")[1]?.split("-")[0] || null,
				fonte: "Programathor",
				titulo,
				empresa: info[0] || "",
				localizacao: info[1] || "",
				tipoEmpresa: info[2] || "",
				salario: info[3] || "",
				senioridade: info[4] || "",
				contrato: info[5] || "",
				skills,
				link: linkRelativo ? `https://programathor.com.br${linkRelativo}` : "",
			});
		}
	});
	const resultado = { docs };
	setCache(cacheKey, resultado, 10);
	return resultado;
}
async function buscarRemotar(paginas = 999) {
	const cacheKey = `remotar-${paginas}`;
	const cacheDados = getCache(cacheKey);
	if (cacheDados) return cacheDados;
	const firstFetchTs = new Date().toISOString();
	const primeiraUrl = `https://api.remotar.com.br/timeline?page=1&firstFetchTs=${firstFetchTs}`;
	const primeiraResposta = await fetchComTimeout(primeiraUrl, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" } }, 30000);
	if (!primeiraResposta.ok) throw new Error("Erro ao buscar Remotar");
	const primeiraPagina = await primeiraResposta.json();
	const totalPaginas = Math.min(primeiraPagina.meta?.last_page || 1, Number(paginas));
	let docs = Array.isArray(primeiraPagina.data) ? primeiraPagina.data : [];
	const requisicoes = [];
	for (let pagina = 2; pagina <= totalPaginas; pagina++) {
		const url = `https://api.remotar.com.br/timeline?page=${pagina}&firstFetchTs=${firstFetchTs}`;
		requisicoes.push(fetchComTimeout(url, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" } }, 30000).then((resposta) => resposta.ok ? resposta.json() : null).then((json) => Array.isArray(json?.data) ? json.data : []).catch(() => []));
	}
	const resultados = await Promise.all(requisicoes);
	docs = docs.concat(resultados.flat());
	const resultado = { docs };
	setCache(cacheKey, resultado, 10);
	return resultado;
}
async function buscarOnStrider() {
	const cacheKey = "onstrider";
	const cacheDados = getCache(cacheKey);
	if (cacheDados) return cacheDados;
	const url = "https://www.onstrider.com/jobs";
	const resposta = await fetchComTimeout(url, { headers: { "User-Agent": "Mozilla/5.0", Accept: "text/html" } });
	if (!resposta.ok) throw new Error("Erro ao buscar OnStrider");
	const html = await resposta.text();
	const $ = cheerio.load(html);
	const docs = [];
	$("ul[data-dynamic] > li").each((index, element) => {
		const card = $(element);
		const titulo = card.find("h2").first().text().trim();
		const linkRelativo = card.find('a[href^="/jobs/"]').first().attr("href") || "";
		const detalhes = card.find("div.mb-7 span").map((i, el) => $(el).text().trim()).get();
		const skills = card.find("ul.flex.items-center span").map((i, el) => $(el).text().trim()).get();
		if (titulo) {
			docs.push({
				id: linkRelativo.split("/jobs/")[1] || titulo.toLowerCase().replace(/\s+/g, "-"),
				fonte: "OnStrider",
				titulo,
				localizacao: detalhes[0] || "",
				empresa: detalhes[1] || "US Company",
				experiencia: detalhes[2] || "",
				contrato: detalhes[3] || "",
				skills,
				link: linkRelativo ? `https://www.onstrider.com${linkRelativo}` : "https://www.onstrider.com/jobs",
			});
		}
	});
	const resultado = { docs };
	setCache(cacheKey, resultado, 10);
	return resultado;
}
async function buscarWorkingNomads() {
	const cacheKey = "workingnomads";
	const cacheDados = getCache(cacheKey);
	if (cacheDados) return cacheDados;
	const url = "https://www.workingnomads.com/jobsapi/_search";
	const body = {
		size: 100,
		query: { match_all: {} },
		sort: [{ premium: { order: "desc" } }, { pub_date: { order: "desc" } }]
	};
	const resposta = await fetchComTimeout(url, {
		method: "POST",
		headers: {
			"User-Agent": "Mozilla/5.0",
			Accept: "application/json",
			"Content-Type": "application/json;charset=utf-8",
			Origin: "https://www.workingnomads.com",
			Referer: "https://www.workingnomads.com/jobs",
		},
		body: JSON.stringify(body),
	}, 30000);
	if (!resposta.ok) {
		const texto = await resposta.text();
		throw new Error(`Working Nomads HTTP ${resposta.status}: ${texto.slice(0, 200)}`);
	}
	const json = await resposta.json();
	const docs = Array.isArray(json.hits?.hits) ? json.hits.hits.map((item) => item._source).filter((vaga) => !vaga.expired) : [];
	const resultado = { docs };
	setCache(cacheKey, resultado, 10);
	return resultado;
}
app.get("/api/vagas", async (req, res) => {
	try {
		const cacheKey = `todas-vagas-${req.query.remotarPaginas || 999}`;
		const cacheDados = getCache(cacheKey);
		if (cacheDados) return res.json(cacheDados);
		const fontes = [
			{ nome: "X-Team", tipo: "xteam", executar: () => buscarXTeam() },
			{ nome: "Programathor", tipo: "programathor", executar: () => buscarProgramathor(req.query.programathorPage || 2) },
			{ nome: "Remotar", tipo: "remotar", executar: () => buscarRemotar(req.query.remotarPaginas || 999) },
			{ nome: "OnStrider", tipo: "onstrider", executar: () => buscarOnStrider() },
			{ nome: "Working Nomads", tipo: "workingnomads", executar: () => buscarWorkingNomads() },
		];
		const resultados = await Promise.allSettled(fontes.map(async (fonte) => {
			const resultado = await fonte.executar();
			return { fonte: fonte.nome, tipo: fonte.tipo, docs: resultado.docs || [] };
		}));
		const fontesComErro = [];
		const docs = [];
		resultados.forEach((resultado, index) => {
			if (resultado.status === "fulfilled") {
				resultado.value.docs.forEach((vaga) => docs.push({ ...vaga, _fonteNome: resultado.value.fonte, _fonteTipo: resultado.value.tipo }));
			} else {
				console.error("Fonte com erro:", fontes[index].nome, resultado.reason);
				fontesComErro.push(fontes[index].nome);
			}
		});
		const resposta = { docs, total: docs.length, fontesComErro, cache: false };
		setCache(cacheKey, resposta, 10);
		res.json(resposta);
	} catch (erro) {
		console.error("Erro geral na rota /api/vagas:", erro);
		res.status(500).json({ erro: "Erro geral ao buscar vagas", detalhe: erro.message });
	}
});
app.get("/api/vagas/xteam", async (req, res) => {
	try { res.json(await buscarXTeam()); } catch { res.status(500).json({ erro: "Erro ao buscar vagas da X-Team" }); }
});
app.get("/api/vagas/programathor", async (req, res) => {
	try { res.json(await buscarProgramathor(req.query.page || 2)); } catch { res.status(500).json({ erro: "Erro ao buscar vagas da Programathor" }); }
});
app.get("/api/vagas/remotar", async (req, res) => {
	try { res.json(await buscarRemotar(req.query.paginas || 999)); } catch { res.status(500).json({ erro: "Erro ao buscar vagas da Remotar" }); }
});
app.get("/api/vagas/onstrider", async (req, res) => {
	try { res.json(await buscarOnStrider()); } catch { res.status(500).json({ erro: "Erro ao buscar vagas da OnStrider" }); }
});
app.get("/api/vagas/workingnomads", async (req, res) => {
	try { res.json(await buscarWorkingNomads()); } catch (erro) { res.status(500).json({ erro: "Erro ao buscar vagas da Working Nomads", detalhe: erro.message }); }
});
app.listen(PORT, () => console.log(`Servidor rodando em http://localhost:${PORT}`));
