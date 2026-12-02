/**
 * GitHub Repo Health & Diff Analyzer Service
 *
 * Analyzes explicit git unified diff patches accurately OR queries the live
 * GitHub REST API (`api.github.com`) for real repository / pull request stats.
 * Never fabricates maintenance scores, contributor counts, or security claims.
 */

export interface GithubSummarizerRequest {
  repoUrl: string;
  diffOrPatch?: string;
  pullRequestNumber?: number;
  includeHealthMetrics?: boolean;
}

export interface FileChangeStat {
  filename: string;
  status: "added" | "modified" | "deleted" | "renamed";
  additions: number;
  deletions: number;
  isBreakingChangeRisk: boolean;
}

export interface CodebaseHealthOverview {
  stars?: number;
  forks?: number;
  openIssues?: number;
  defaultBranch?: string;
  primaryLanguage?: string | null;
  license?: string | null;
  lastPushedAt?: string | null;
  archived?: boolean;
}

export interface GithubSummarizerResult {
  success: boolean;
  statusCode?: number;
  repo: string;
  dataSource: "diff_patch" | "github_api";
  executiveSummary: string;
  totalFilesChanged: number;
  additions: number;
  deletions: number;
  keyHighlights: string[];
  fileBreakdown: FileChangeStat[];
  codebaseHealth?: CodebaseHealthOverview;
  analyzedAt: string;
  error?: string;
}

const SECRET_HINT_REGEX =
  /(AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9_]{20,}|sk_live_[A-Za-z0-9]{16,}|sk-(?:ant|proj)-[A-Za-z0-9_-]{20,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/;

function extractOwnerRepo(rawUrl: string): string {
  const cleaned = (rawUrl || "")
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/^\/+|\/+$/g, "");
  const parts = cleaned.split("/").filter(Boolean);
  return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : "";
}

function parseUnifiedDiff(repo: string, patch: string): GithubSummarizerResult {
  const lines = patch.split("\n");
  let totalAdditions = 0;
  let totalDeletions = 0;
  let secretSuspicion = false;
  const files: FileChangeStat[] = [];
  let current: FileChangeStat | null = null;

  for (const line of lines) {
    if (line.startsWith("diff --git ")) {
      const parts = line.split(" ");
      const fname = parts[parts.length - 1]?.replace(/^b\//, "") || "unknown";
      current = {
        filename: fname,
        status: "modified",
        additions: 0,
        deletions: 0,
        isBreakingChangeRisk: /api|schema|types|breaking|migration/i.test(fname),
      };
      files.push(current);
      continue;
    }

    if (current && line.startsWith("new file mode")) {
      current.status = "added";
      continue;
    }
    if (current && line.startsWith("deleted file mode")) {
      current.status = "deleted";
      continue;
    }
    if (current && line.startsWith("rename from")) {
      current.status = "renamed";
      continue;
    }

    if (line.startsWith("+") && !line.startsWith("+++")) {
      totalAdditions++;
      if (current) current.additions++;
      if (SECRET_HINT_REGEX.test(line)) secretSuspicion = true;
    } else if (line.startsWith("-") && !line.startsWith("---")) {
      totalDeletions++;
      if (current) current.deletions++;
    }
  }

  const breakingCount = files.filter((f) => f.isBreakingChangeRisk).length;
  const highlights: string[] = [
    `Parsed ${files.length} changed file(s) with +${totalAdditions} additions and -${totalDeletions} deletions.`,
  ];
  if (breakingCount > 0) {
    highlights.push(`${breakingCount} file(s) touch API, schema, type, or migration surfaces.`);
  }
  highlights.push(
    secretSuspicion
      ? "WARNING: Added diff lines matched potential credential/key patterns."
      : "No known credential signature matched added diff lines.",
  );

  return {
    success: true,
    repo,
    dataSource: "diff_patch",
    executiveSummary: `Diff for ${repo} modifies ${files.length} file(s) (+${totalAdditions}/-${totalDeletions}).`,
    totalFilesChanged: files.length,
    additions: totalAdditions,
    deletions: totalDeletions,
    keyHighlights: highlights,
    fileBreakdown: files.slice(0, 25),
    analyzedAt: new Date().toISOString(),
  };
}

export async function analyzeGithubRepo(req: GithubSummarizerRequest): Promise<GithubSummarizerResult> {
  const analyzedAt = new Date().toISOString();
  const ownerRepo = extractOwnerRepo(req?.repoUrl || "");
  const patch = typeof req?.diffOrPatch === "string" ? req.diffOrPatch.trim() : "";

  if (!ownerRepo && !patch) {
    return {
      success: false,
      statusCode: 400,
      repo: req?.repoUrl || "",
      dataSource: "github_api",
      executiveSummary: "",
      totalFilesChanged: 0,
      additions: 0,
      deletions: 0,
      keyHighlights: [],
      fileBreakdown: [],
      analyzedAt,
      error: "Provide a valid GitHub 'repoUrl' (e.g. https://github.com/owner/repo) or a non-empty 'diffOrPatch'.",
    };
  }

  if (patch) {
    return parseUnifiedDiff(ownerRepo || req.repoUrl, patch);
  }

  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "aipages-github-summarizer/1.0",
  };
  const ghToken = process.env.GITHUB_TOKEN?.trim();
  if (ghToken) headers.Authorization = `Bearer ${ghToken}`;

  try {
    const repoRes = await fetch(`https://api.github.com/repos/${ownerRepo}`, {
      headers,
      signal: AbortSignal.timeout(10_000),
    });

    if (!repoRes.ok) {
      return {
        success: false,
        statusCode: repoRes.status === 404 ? 404 : 502,
        repo: ownerRepo,
        dataSource: "github_api",
        executiveSummary: "",
        totalFilesChanged: 0,
        additions: 0,
        deletions: 0,
        keyHighlights: [],
        fileBreakdown: [],
        analyzedAt,
        error: `GitHub API returned HTTP ${repoRes.status} for '${ownerRepo}'.`,
      };
    }

    const repoData = (await repoRes.json()) as Record<string, any>;
    const health: CodebaseHealthOverview = {
      stars: Number(repoData.stargazers_count ?? 0),
      forks: Number(repoData.forks_count ?? 0),
      openIssues: Number(repoData.open_issues_count ?? 0),
      defaultBranch: String(repoData.default_branch || "main"),
      primaryLanguage: repoData.language ?? null,
      license: repoData.license?.spdx_id ?? repoData.license?.name ?? null,
      lastPushedAt: repoData.pushed_at ?? null,
      archived: Boolean(repoData.archived),
    };

    const highlights: string[] = [
      `Language: ${health.primaryLanguage || "Unspecified"} | Stars: ${health.stars} | Forks: ${health.forks}`,
      `Open issues: ${health.openIssues} | Default branch: ${health.defaultBranch} | License: ${health.license || "None"}`,
    ];

    let totalFilesChanged = 0;
    let additions = 0;
    let deletions = 0;
    let fileBreakdown: FileChangeStat[] = [];
    let summary = `${ownerRepo}: ${repoData.description || "GitHub repository"} (${health.stars} stars, ${health.openIssues} open issues, last pushed ${health.lastPushedAt || "unknown"}).`;

    if (typeof req.pullRequestNumber === "number" && req.pullRequestNumber > 0) {
      const prNum = Math.floor(req.pullRequestNumber);
      const [prRes, prFilesRes] = await Promise.all([
        fetch(`https://api.github.com/repos/${ownerRepo}/pulls/${prNum}`, {
          headers,
          signal: AbortSignal.timeout(10_000),
        }),
        fetch(`https://api.github.com/repos/${ownerRepo}/pulls/${prNum}/files?per_page=25`, {
          headers,
          signal: AbortSignal.timeout(10_000),
        }),
      ]);

      if (!prRes.ok) {
        return {
          success: false,
          statusCode: prRes.status === 404 ? 404 : 502,
          repo: ownerRepo,
          dataSource: "github_api",
          executiveSummary: "",
          totalFilesChanged: 0,
          additions: 0,
          deletions: 0,
          keyHighlights: [],
          fileBreakdown: [],
          analyzedAt,
          error: `GitHub PR #${prNum} lookup returned HTTP ${prRes.status}.`,
        };
      }

      const prData = (await prRes.json()) as Record<string, any>;
      totalFilesChanged = Number(prData.changed_files ?? 0);
      additions = Number(prData.additions ?? 0);
      deletions = Number(prData.deletions ?? 0);
      summary = `PR #${prNum} (${String(prData.title || "").trim()}) in ${ownerRepo}: ${totalFilesChanged} files changed (+${additions}/-${deletions}), state=${prData.state}.`;
      highlights.unshift(summary);

      if (prFilesRes.ok) {
        const filesJson = (await prFilesRes.json()) as Array<Record<string, any>>;
        fileBreakdown = filesJson.map((f) => ({
          filename: String(f.filename || "unknown"),
          status: (f.status as FileChangeStat["status"]) || "modified",
          additions: Number(f.additions ?? 0),
          deletions: Number(f.deletions ?? 0),
          isBreakingChangeRisk: /api|schema|types|breaking|migration/i.test(String(f.filename || "")),
        }));
      }
    }

    return {
      success: true,
      repo: ownerRepo,
      dataSource: "github_api",
      executiveSummary: summary,
      totalFilesChanged,
      additions,
      deletions,
      keyHighlights: highlights,
      fileBreakdown,
      ...(req.includeHealthMetrics !== false ? { codebaseHealth: health } : {}),
      analyzedAt,
    };
  } catch (err: unknown) {
    return {
      success: false,
      statusCode: 502,
      repo: ownerRepo,
      dataSource: "github_api",
      executiveSummary: "",
      totalFilesChanged: 0,
      additions: 0,
      deletions: 0,
      keyHighlights: [],
      fileBreakdown: [],
      analyzedAt,
      error: `GitHub API fetch failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
