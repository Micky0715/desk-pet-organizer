'use strict';
function percentile(values,p) {
  const sorted=[...values].sort((a,b)=>a-b);
  return sorted[Math.max(0,Math.ceil(sorted.length*p)-1)]||0;
}
function metrics(results) {
  const total=results.length;
  const assigned=results.filter(x=>x.predicted).length;
  const labeled=results.filter(x=>x.topic).length;
  const correct=results.filter(x=>x.predicted && x.predicted===x.topic).length;
  const refused=results.filter(x=>x.abstain && !x.predicted).length;
  const ambiguous=results.filter(x=>x.abstain).length;
  const ratio=(x,y)=>y?x/y:0;
  const precision=ratio(correct,assigned),recall=ratio(correct,labeled);
  return {total,assigned,labeled,correct,wrong:assigned-correct,ambiguous,refused,
    precision,recall,f1:ratio(2*precision*recall,precision+recall),
    coverage:ratio(assigned,total),wrongRate:ratio(assigned-correct,total),
    manualRate:ratio(total-assigned,total),blocked:ratio(refused,ambiguous)};
}
function timing(ms) {
  return {trials:ms.length,avgMs:ms.reduce((a,b)=>a+b,0)/ms.length,p50Ms:percentile(ms,.5),p95Ms:percentile(ms,.95)};
}
module.exports={metrics,timing,percentile};
