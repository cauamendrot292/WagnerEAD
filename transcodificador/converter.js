const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { createWriteStream } = require("node:fs");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");

const executar = promisify(execFile);

const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const CHAVE = process.env.SUPABASE_SERVICE_KEY;
const BUCKET = "videos";

const QUALIDADES = [
  { altura: 360, video: 800, audio: 96 },
  { altura: 720, video: 2800, audio: 128 },
  { altura: 1080, video: 5000, audio: 192 },
];

if (!SUPABASE_URL || !CHAVE) {
  console.error("Defina SUPABASE_URL e SUPABASE_SERVICE_KEY no arquivo .env");
  process.exit(1);
}

const cabecalhos = { apikey: CHAVE, Authorization: `Bearer ${CHAVE}` };

async function aulasPendentes() {
  const filtro = encodeURIComponent(`*/${BUCKET}/originais/*`);
  const url = `${SUPABASE_URL}/rest/v1/aula?select=id_aula,titulo,url_video&tipo_midia=eq.video&url_video=like.${filtro}`;
  const r = await fetch(url, { headers: cabecalhos });
  if (!r.ok) throw new Error("Erro ao buscar aulas: " + (await r.text()));
  return r.json();
}

async function baixar(url, destino) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Não consegui baixar o vídeo (${r.status})`);
  await pipeline(Readable.fromWeb(r.body), createWriteStream(destino));
}

async function dimensoes(arquivo) {
  const { stdout } = await executar("ffprobe", [
    "-v", "error",
    "-select_streams", "v:0",
    "-show_entries", "stream=width,height",
    "-of", "csv=p=0",
    arquivo,
  ]);
  const [largura, altura] = stdout.trim().split(",").map(Number);
  if (!largura || !altura) throw new Error("Arquivo sem trilha de vídeo");
  return { largura, altura };
}

async function converter(entrada, pasta, origem) {
  let escolhidas = QUALIDADES.filter((q) => q.altura <= origem.altura);
  if (escolhidas.length === 0) escolhidas = [QUALIDADES[0]];

  const master = ["#EXTM3U", "#EXT-X-VERSION:3"];

  for (const q of escolhidas) {
    const nome = `${q.altura}p`;
    await fs.mkdir(path.join(pasta, nome), { recursive: true });
    console.log(`  gerando ${nome}...`);

    await executar("ffmpeg", [
      "-y", "-i", entrada,
      "-vf", `scale=-2:${q.altura}`,
      "-c:v", "libx264", "-preset", "veryfast", "-profile:v", "main", "-pix_fmt", "yuv420p",
      "-b:v", `${q.video}k`,
      "-g", "48", "-keyint_min", "48", "-sc_threshold", "0",
      "-c:a", "aac", "-b:a", `${q.audio}k`, "-ac", "2",
      "-f", "hls",
      "-hls_time", "6",
      "-hls_playlist_type", "vod",
      "-hls_segment_filename", path.join(pasta, nome, "seg_%03d.ts"),
      path.join(pasta, nome, "index.m3u8"),
    ], { maxBuffer: 50 * 1024 * 1024 });

    const largura = Math.round((origem.largura * q.altura) / origem.altura / 2) * 2;
    master.push(`#EXT-X-STREAM-INF:BANDWIDTH=${(q.video + q.audio) * 1000},RESOLUTION=${largura}x${q.altura}`);
    master.push(`${nome}/index.m3u8`);
  }

  await fs.writeFile(path.join(pasta, "master.m3u8"), master.join("\n") + "\n");
}

async function enviarPasta(pasta, destino) {
  const arquivos = await fs.readdir(pasta, { recursive: true });
  let enviados = 0;

  for (const relativo of arquivos) {
    const caminho = path.join(pasta, relativo);
    if ((await fs.stat(caminho)).isDirectory()) continue;

    const nome = relativo.split(path.sep).join("/");
    const tipo = nome.endsWith(".m3u8") ? "application/vnd.apple.mpegurl" : "video/mp2t";

    const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${destino}/${nome}`, {
      method: "POST",
      headers: { ...cabecalhos, "Content-Type": tipo, "x-upsert": "true", "cache-control": "max-age=3600" },
      body: await fs.readFile(caminho),
    });

    if (!r.ok) throw new Error(`Falha ao enviar ${nome}: ${await r.text()}`);
    enviados++;
  }

  return enviados;
}

async function atualizarAula(id, url) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/aula?id_aula=eq.${id}`, {
    method: "PATCH",
    headers: { ...cabecalhos, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ url_video: url }),
  });
  if (!r.ok) throw new Error("Erro ao atualizar a aula: " + (await r.text()));
}

async function processar() {
  const aulas = await aulasPendentes();

  if (aulas.length === 0) {
    console.log(`[${new Date().toLocaleTimeString("pt-BR")}] Nenhum vídeo para converter.`);
    return;
  }

  for (const aula of aulas) {
    console.log(`Aula ${aula.id_aula} - ${aula.titulo}`);
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "hls-"));

    try {
      const entrada = path.join(tmp, "original");
      await baixar(aula.url_video, entrada);

      const origem = await dimensoes(entrada);
      console.log(`  original: ${origem.largura}x${origem.altura}`);

      const saida = path.join(tmp, "hls");
      await converter(entrada, saida, origem);

      const total = await enviarPasta(saida, `hls/${aula.id_aula}`);
      const novaUrl = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/hls/${aula.id_aula}/master.m3u8`;
      await atualizarAula(aula.id_aula, novaUrl);

      console.log(`  ${total} arquivos enviados`);
      console.log(`  pronto: ${novaUrl}`);
    } catch (e) {
      console.error(`  erro: ${e.message}`);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  }
}

async function iniciar() {
  const repetir = process.argv.includes("--loop");

  do {
    try {
      await processar();
    } catch (e) {
      console.error(e.message);
    }
    if (repetir) await new Promise((r) => setTimeout(r, 60000));
  } while (repetir);
}

iniciar();
