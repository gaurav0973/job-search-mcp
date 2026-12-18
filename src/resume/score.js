// An estimate of how well a resume fits one job. Real applicant tracking systems differ,
// so this measures two things they commonly depend on: the job's skill keywords and a
// layout that can be read as text.

export const TARGET = 90;

const TERMS = ["Java", "Python", "JavaScript", "TypeScript", "C", "C++", "C#", "Go", "Rust", "Kotlin", "Swift", "Scala", "Ruby", "PHP", "R", "SQL", "HTML", "CSS", "Tailwind CSS", "React", "React Native", "Angular", "Vue", "Next.js", "Node.js", "Express", "Spring", "Spring Boot", "Django", "Flask", "FastAPI", ".NET", "GraphQL", "REST", "gRPC", "Socket.IO", "Webhooks", "JWT", "OAuth", "Microservices", "MySQL", "PostgreSQL", "MongoDB", "Redis", "Cassandra", "DynamoDB", "Elasticsearch", "Prisma", "Kafka", "RabbitMQ", "Spark", "Hadoop", "Airflow", "Snowflake", "AWS", "Azure", "GCP", "Docker", "Kubernetes", "Terraform", "Jenkins", "CI/CD", "Git", "Linux", "Android", "iOS", "Flutter", "Machine Learning", "Deep Learning", "NLP", "Computer Vision", "LLM", "RAG", "MCP", "AI Agents", "Tool Calling", "Prompt Engineering", "Context Engineering", "Embeddings", "Vector Search", "LangGraph", "LangChain", "OpenAI", "Claude", "Pinecone", "PyTorch", "TensorFlow", "scikit-learn", "Pandas", "NumPy", "Tableau", "Power BI", "Excel", "Selenium", "Playwright", "Jest", "JUnit", "Data Structures", "Algorithms", "System Design", "OOP", "Agile", "Verilog", "SystemVerilog", "VHDL"];

const ALIASES = {
  javascript: ["js"], "node.js": ["nodejs", "node"], react: ["reactjs", "react.js"], "next.js": ["nextjs"], vue: ["vuejs", "vue.js"],
  express: ["express.js", "expressjs"], postgresql: ["postgres"], mongodb: ["mongo"], kubernetes: ["k8s"], go: ["golang"],
  gcp: ["google cloud"], aws: ["amazon web services"], "ci/cd": ["continuous integration"], rest: ["restful", "rest api", "rest apis"],
  llm: ["llms", "large language model", "large language models"], oop: ["object oriented", "object-oriented"], "machine learning": ["ml"],
  oauth: ["oidc"], "ai agents": ["ai agent", "agentic"], webhooks: ["webhook"], embeddings: ["embedding"],
};
// Everyday words too: match these only when written exactly like this.
const CASE_SENSITIVE = { c: "C", r: "R", go: "Go", rest: "REST", express: "Express", spring: "Spring", excel: "Excel", swift: "Swift", rag: "RAG" };

const found = (word, text, flags = "i") =>
  new RegExp(`(?<![\\w+#])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w+#])`, flags).test(text);

export function mentions(text, skill) {
  const key = skill.toLowerCase();
  if (key === "javascript") text = text.replace(/\w\.js\b/gi, " "); // "Node.js" isn't a request for JavaScript
  if (key === "go") text = text.replace(/\bGo(?=\s+(?:to|ahead|beyond|above|through|further)\b)/g, "");
  const direct = Object.hasOwn(CASE_SENSITIVE, key) ? found(CASE_SENSITIVE[key], text, "") : found(skill, text);
  return direct || (Object.hasOwn(ALIASES, key) && ALIASES[key].some((a) => found(a, text)));
}

/** matched: skills the job asks for that the resume shows. missing: the ones it doesn't. */
export function compare(resumeText, skills, description) {
  const known = (skill) => TERMS.some((t) => t.toLowerCase() === skill.toLowerCase() || mentions(skill, t));
  const vocabulary = [...TERMS, ...skills.filter((s) => s && !known(s))];
  const asked = [...new Set(vocabulary.filter((t) => mentions(description, t)))];
  return { matched: asked.filter((t) => mentions(resumeText, t)), missing: asked.filter((t) => !mentions(resumeText, t)) };
}

const CHECKS = [
  ["email address", (tex) => /[\w.+-]+@[\w-]+\.\w+/.test(tex)],
  ["phone number", (tex, text) => /\+?\d[\d -]{8,}\d/.test(text)],
  ["experience or projects section", (tex) => /\\section\{[^}]*(experience|project)/i.test(tex)],
  ["skills section", (tex) => /\\section\{[^}]*skill/i.test(tex)],
  ["education section", (tex) => /\\section\{[^}]*education/i.test(tex)],
  ["machine-readable text (\\pdfgentounicode=1)", (tex) => /^[^%\n]*\\pdfgentounicode\s*=\s*1/m.test(tex)],
  ["no images or columns", (tex) => !/^[^%\n]*\\(includegraphics|begin\{multicols)/m.test(tex)],
];

/** score is null when the description names too few skills to judge. */
export function atsScore(tex, text, skills, description) {
  const { matched, missing } = compare(text, skills, description);
  const failed = CHECKS.filter(([, ok]) => !ok(tex, text)).map(([name]) => name);
  const asked = matched.length + missing.length;
  const keywords = asked ? Math.round((100 * matched.length) / asked) : null;
  const format = Math.round((100 * (CHECKS.length - failed.length)) / CHECKS.length);
  const score = asked < 3 ? null : Math.round(0.7 * keywords + 0.3 * format);
  return { score, passes: score !== null && score >= TARGET, keywords, format, matched, missing, formatProblems: failed };
}
