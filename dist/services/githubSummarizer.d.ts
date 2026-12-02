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
export declare function analyzeGithubRepo(req: GithubSummarizerRequest): Promise<GithubSummarizerResult>;
//# sourceMappingURL=githubSummarizer.d.ts.map