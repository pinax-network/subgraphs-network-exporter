// Operator gas balances (k8s-subgraphs#1387). Each indexer-agent signs renewals,
// reallocations and redemptions with its operator key, so an operator wallet out of
// Arbitrum ETH silently stops every one of them. OPERATORS lists the agent operator
// of each indexer as `indexer=operator` pairs; only those wallets are read, so a
// dormant authorized operator never looks like an empty wallet.
export type OperatorPair = { indexer: string; operator: string };

const ADDRESS = /^0x[0-9a-f]{40}$/;

export function parseOperators(spec: string): OperatorPair[] {
  const pairs: OperatorPair[] = [];
  for (const raw of spec.split(",").map((s) => s.trim()).filter(Boolean)) {
    const [indexer, operator, extra] = raw.toLowerCase().split("=").map((s) => s.trim());
    if (extra !== undefined || !ADDRESS.test(indexer ?? "") || !ADDRESS.test(operator ?? ""))
      throw Error(`Invalid OPERATORS entry: ${raw} (expected indexer=operator)`);
    if (pairs.some((p) => p.operator === operator)) throw Error(`Duplicate operator: ${operator}`);
    pairs.push({ indexer, operator });
  }
  return pairs;
}

export type GasRow = OperatorPair & { indexerName: string; wei: bigint };

export function renderGas(rows: GasRow[]): string {
  const out = [
    "# HELP indexer_operator_balance_eth Arbitrum One ETH balance of the indexer's agent operator wallet",
    "# TYPE indexer_operator_balance_eth gauge",
  ];
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ");
  for (const r of rows) {
    // BigInt keeps wei exact; 1e-18 resolution is beyond what a float gauge needs.
    const eth = Number(r.wei / 10n ** 9n) / 1e9;
    out.push(`indexer_operator_balance_eth{indexer="${esc(r.indexer)}",indexer_name="${esc(r.indexerName)}",operator="${esc(r.operator)}"} ${eth.toFixed(9)}`);
  }
  return out.join("\n") + "\n";
}

export async function operatorBalances(rpcUrl: string, pairs: OperatorPair[]): Promise<Map<string, bigint>> {
  const call = async (method: string, params: unknown[]) => {
    const r = await fetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) throw Error("Gas RPC HTTP " + r.status);
    const j = (await r.json()) as { result?: string; error?: unknown };
    if (j.error || typeof j.result !== "string") throw Error("Gas RPC unavailable");
    return j.result;
  };
  if ((await call("eth_chainId", [])) !== "0xa4b1") throw Error("Gas RPC chain mismatch");
  const balances = new Map<string, bigint>();
  for (const p of pairs) balances.set(p.operator, BigInt(await call("eth_getBalance", [p.operator, "latest"])));
  return balances;
}
