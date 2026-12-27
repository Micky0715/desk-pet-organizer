'use strict';

const path = require('path');
const { samePath, contains, sourceDirectory, physicalDirectory, isProtectedDirectory } = require('../core/locations');
const { preparePlan, describePlan, retargetPlan, applyPlan, organize, confirmPending } = require('../core/organizer');
const { normalizeRule, validateRule } = require('../core/rules');
const { defaultRoot } = require('./store');
const {PreferenceStore,keywordFor}=require('../core/preferences');
const {normalizeDictionary}=require('../core/topic-dictionary');
const { MODES, DEFAULT_MODE, iconId, arrange, overlapCount } = require('../core/layout');
const { selectTopics,prepareTopicMoves } = require('../core/topic-moves');
const {layoutComplete}=require('./desktop-layout');

// Keep scope IDs, preview tokens and filesystem paths in the main process.
// A renderer can choose entries of the current preview, never supply a move list.
class Scopes {
  constructor({ store, journals, protectedRoots = [], extractorFactory, checkAttributes = true, desktopLayout = null }) {
    this.store = store;
    this.journals = journals;
    this.protectedRoots = protectedRoots;
    this.extractorFactory = extractorFactory;
    this.checkAttributes = checkAttributes;
    this.desktopLayout = desktopLayout;
    this.revision = 0;
    this.preview = null;
  }

  available() {
    if (this.writing) throw new Error('正在处理文件，请稍后再试');
  }

  async exclusive(fn) {
    this.available();
    this.writing=true;
    try { return await fn(); } finally { this.writing=false; }
  }

  run(...args) { return this.exclusive(()=>this._run(...args)); }
  confirm(...args) { return this.exclusive(()=>this._confirm(...args)); }
  undo(...args) { return this.exclusive(()=>this._undo(...args)); }

  invalidate() {
    this.preview = null;
    this.revision++;
  }

  get active() { return this.store.data.activeWorkspace; }

  requireActive(id) {
    if (id !== this.active) throw new Error('整理位置已切换，请在当前位置重新预览');
    return this.store.ws(id);
  }

  scope(id) {
    return {
      ...this.store.ws(id),
      reviewPaths:this.batches(id).flatMap(b=>b.items.filter(i=>i.review).map(i=>i.src)),
      sample: id === 'sample',
      checkAttributes: this.checkAttributes && id !== 'sample',
      protectedRoots: id === 'sample' ? [] : this.protectedRoots,
    };
  }

  journal(id) {
    return id === 'sample' ? this.journals.sample : this.journals.real;
  }

  batches(id) {
    const ws = this.store.ws(id);
    return this.journal(id).batches().filter(b => samePath(b.scanDir, ws.scanDir));
  }

  reconcile() {
    for (const [id, ws] of Object.entries(this.store.data.workspaces)) {
      const history = this.batches(id);
      ws.pending = ws.pending.filter(p => {
        const b = history.find(b => b.id === p.batchId);
        return b && !b.items.some(i=>i.review && samePath(i.src,p.path)) && !b.restoreStarted && !b.undo && samePath(path.dirname(p.path), ws.scanDir)
          && !b.items.some(i => i.status === 'moved' && samePath(i.src, p.path));
      });
    }
    this.store.save();
  }

  activate(id) {
    this.available();
    this.invalidate();
    return this.store.activate(id);
  }

  async pick(dir) {
    this.available();
    const canonical = await sourceDirectory(dir, this.protectedRoots);
    this.available();
    const desktop = this.store.ws('real').scanDir;
    this.invalidate();
    if (samePath(dir, desktop) || samePath(canonical, desktop)) return this.store.activate('real');
    return this.store.selectFolder(canonical);
  }

  async configure(id, patch) {
    this.available();
    const ws = this.requireActive(id);
    if (id === 'sample') throw new Error('样例目录固定，请在左侧选择真实位置');
    if (patch.targetRoot || patch.resetTarget) {
      const next = patch.resetTarget ? defaultRoot(ws.scanDir) : patch.targetRoot;
      const real = await physicalDirectory(next);
      const blocked = await isProtectedDirectory(real, this.protectedRoots);
      this.available();
      this.requireActive(id);
      if (blocked) throw new Error('不能将应用数据或系统目录设为归档目录');
      // Previously suggested targets are tied to the old root.
      if (!samePath(ws.targetRoot, next)) ws.pending = [];
      ws.targetRoot = next;
    }
    if (typeof patch.strictVerification==='boolean') ws.strictVerification=patch.strictVerification;
    if (typeof patch.byType === 'boolean') ws.byType = patch.byType;
    this.invalidate();
    this.store.save();
  }

  preferenceView(id) {
    return new PreferenceStore(this.store.ws(id).preferences).view();
  }

  updateLearning(id,patch) {
    this.available();
    const ws=this.requireActive(id);
    if (id==='sample') throw Error('样例不会记录偏好');
    const before={preferences:ws.preferences,dictionary:ws.dictionary};
    if (patch.action==='dictionary') {
      ws.dictionary=normalizeDictionary(patch.rows);
    } else {
      const prefs=new PreferenceStore(ws.preferences);
      prefs.update(patch);
      ws.preferences=prefs.data;
    }
    try {this.store.save();}
    catch(e) {Object.assign(ws,before);throw e;}
    this.invalidate();
    return this.preferenceView(id);
  }

  rememberChoices(id,choices) {
    if (id==='sample'||!choices.length) return;
    const ws=this.store.ws(id),prefs=new PreferenceStore(ws.preferences);
    if (!prefs.data.learn) return;
    // One batch edit is one confirmation per keyword. Mixed destinations
    // within the same edit do not constitute a preference.
    const unique=new Map();
    for (const choice of choices) {
      const key=keywordFor(choice.name,ws.dictionary)?.toLowerCase();
      if (!key) continue;
      if (!unique.has(key)) unique.set(key,choice);
      else if (unique.get(key)?.target!==choice.target) unique.set(key,null);
    }
    for (const choice of unique.values()) if (choice) prefs.observe(choice,ws.dictionary);
    if (unique.size) ws.preferences=prefs.data;
  }

  saveRules(id, rules) {
    this.available();
    const ws = this.requireActive(id);
    const list = rules.map(normalizeRule);
    for (const r of list) {
      const problems = validateRule(r);
      if (id === 'sample' && !contains(ws.targetRoot, path.resolve(ws.targetRoot, r.target))) {
        problems.push('样例规则只能使用样例归档目录中的位置');
      }
      if (problems.length) throw new Error('规则「' + r.name + '」：' + problems.join('，'));
    }
    this.invalidate();
    ws.rules = list;
    this.store.save();
    return list;
  }

  async previewFiles(id, onProgress, {archiveMode='central',ocr=false}={}) {
    this.available();
    this.requireActive(id);
    if (id === 'sample') throw new Error('请使用样例体验');
    if (!['central','topics'].includes(archiveMode)) throw new Error('请选择有效的归档方式');
    this.invalidate();
    const revision = this.revision;
    const stale = () => this.revision !== revision || id !== this.active;
    const topics=archiveMode==='topics';
    const plan = await preparePlan({ workspace: this.scope(id), topics,
      extractor: this.extractorFactory({textOnly:topics && !ocr}),
      shouldStop: stale, onProgress: p => { if (!stale()) onProgress?.(p); } });
    if (stale()) throw new Error('预览已过期，请重新预览');
    const desktop = id==='real' && this.desktopLayout ? await this.desktopLayout.inspect(plan.scope.scanDir) : null;
    if (stale()) throw new Error('预览已过期，请重新预览');
    this.preview = { id, plan, desktop };
    return { ...describePlan(plan), archiveMode, layout: desktop && { available: desktop.available,
      reason: desktop.reason, count: desktop.view?.icons.length, hidden:!!desktop.view?.hidden, overlap:desktop.overlap } };
  }

  async retarget({workspace,previewId,ids},target) {
    return this.exclusive(async()=>{
      this.requireActive(workspace);
      const before=this.preview;
      if (!before || before.id!==workspace || before.plan.id!==previewId) throw Error('预览已过期，请重新预览');
      const plan=await retargetPlan(before.plan,ids,target);
      if (this.preview!==before) throw Error('预览已过期，请重新预览');
      this.preview={...before,plan};
      return describePlan(plan);
    });
  }

  async reviewTopics({workspace,previewId,topics}) {
    this.available();
    this.requireActive(workspace);
    const preview=this.preview;
    if (preview?.id!==workspace || !preview.plan.suggestions || preview.plan.id!==previewId) {
      throw new Error('主题预览已过期，请重新预览');
    }
    preview.review=null;
    const draft=await prepareTopicMoves(preview.plan,topics);
    if (preview!==this.preview) throw new Error('整理位置已切换，请重新预览');
    preview.review=draft;
    return {confirmationId:draft.confirmationId,rows:describePlan(draft).rows,
      topics:draft.topics.map(({name,count,existing})=>({name,count,existing}))};
  }

  setLayout(id,mode) {
    this.available();
    const ws=this.requireActive(id);
    if (id!=='real' || !MODES.includes(mode)) throw new Error('请选择有效的桌面排列方式');
    // Changes presentation only. Keep the preview token and checked rows.
    ws.layoutMode=mode;
    this.store.save();
  }

  layoutPreview({workspace,previewId,mode,selectedIds,iconsOnly,topics,confirmationId}) {
    this.requireActive(workspace);
    if (workspace!=='real' || !this.preview?.desktop || this.preview.plan.id!==previewId) {
      throw new Error('请先重新预览我的桌面');
    }
    let plan=this.preview.plan;
    if (plan.suggestions && !iconsOnly) {
      if (confirmationId) {
        if (this.preview.review?.confirmationId!==confirmationId) throw new Error('请重新确认主题');
        plan=this.preview.review;
      } else plan={...plan,entries:selectTopics(plan,topics||[]).flatMap(g=>g.items)};
      selectedIds=plan.entries.map(e=>e.id);
    }
    return this.desktopLayout.project(plan,this.preview.desktop,mode,selectedIds,iconsOnly);
  }

  newerLayout(batch) {
    const all=this.batches('real');
    return all.slice(all.indexOf(batch)+1).some(b=>b.layout?.before && !layoutComplete(b.layout) &&
      (b.layout.only || b.items.some(it=>it.status==='moved') || b.restoreStarted));
  }

  async inspectRestore(id,batchId) {
    this.available();
    this.requireActive(id);
    const batch=this.batches(id).find(b=>b.id===batchId);
    if (id!=='real' || !batch?.layout?.before || !this.desktopLayout) throw new Error('本批没有桌面布局记录');
    if (this.newerLayout(batch)) throw new Error('请先撤回较新的桌面排列');
    return this.desktopLayout.inspectRestore(batch);
  }

  async _run(id, options, onProgress) {
    const ws = this.requireActive(id);
    const common = { journal: this.journal(id), onProgress };
    const startTime=Date.now();
    let res;
    if (options.iconsOnly && id!=='real') throw new Error('只有系统桌面可以调整图标');
    if (id === 'sample') {
      this.invalidate();
      res = await organize({ ...common, workspace: this.scope(id), extractor: this.extractorFactory(), label: '样例整理' });
    } else {
      let plan = this.preview?.plan;
      if (!plan || this.preview.id !== id || plan.id !== options.previewId) {
        throw new Error('当前整理位置没有有效预览，请重新预览');
      }
      const desktop = this.preview.desktop;
      const mode = options.layoutMode ?? ws.layoutMode ?? DEFAULT_MODE;
      if (plan.suggestions && !options.iconsOnly) {
        const confirmed=this.preview.review;
        if (!confirmed || confirmed.confirmationId!==options.confirmationId) throw new Error('请先核对主题文件夹');
        if (confirmed.topics.some(t=>t.existing) && options.allowExisting!==true) {
          throw new Error('请确认是否使用已有的主题文件夹');
        }
        plan=confirmed;
        options={...options,selectedIds:plan.entries.map(e=>e.id)};
      } else if (options.confirmationId) throw new Error('归档模式已改变，请重新预览');
      this.invalidate();
      if (options.iconsOnly) {
        if (!desktop?.available || mode==='keep') throw new Error('当前无法调整桌面图标');
        const layout=await this.desktopLayout.capture(ws.scanDir,mode,desktop,true);
        if (!arrange(layout.before,layout.before,mode).length) {
          if (overlapCount(layout.before)) throw new Error('桌面空间不足，请先归档部分文件或缩小图标');
          return {unchanged:true};
        }
        const batch=await common.journal.startBatch({scanDir:ws.scanDir,targetRoot:ws.targetRoot,label:'只整理桌面图标',layout});
        onProgress?.({phase:'layout',text:'正在排列桌面图标…'});
        await this.desktopLayout.place(common.journal,batch);
        return {batch,iconsOnly:true,moved:[],pending:ws.pending,failed:[],skipped:[]};
      }
      if (!Array.isArray(options.selectedIds) ||
          (!options.selectedIds.length && !plan.entries.some(e => !e.dest))) {
        throw new Error('请先勾选要移动的文件');
      }
      let layout;
      if (desktop) {
        const selected=new Set(options.selectedIds);
        const expected = plan.entries.filter(e=>e.dest && selected.has(e.id)).map(e=>iconId(e.file.path));
        if (!MODES.includes(mode)) throw new Error('请选择有效的桌面排列方式');
        onProgress?.({phase:'layout',text:'正在记录图标位置…'});
        layout = expected.length || !desktop.available
          ? await this.desktopLayout.capture(ws.scanDir,mode,desktop,false,expected)
          : {mode,phase:'waiting',text:'确认移动时会先记录图标位置'};
      }
      res = await applyPlan({ ...common, plan, layout, selectedIds: options.selectedIds,
        label: plan.topics ? '按主题归档' : id === 'real' ? '整理我的桌面' : '整理文件夹 · ' + path.basename(ws.scanDir) });
      this.rememberChoices(id,res.moved.filter(m=>m.decidedBy==='user' && (!plan.topics||!m.evidence?.length))
        .map(m=>({name:m.name,target:plan.topics?path.basename(m.targetDir):m.targetDir,
          mode:plan.topics?'topics':'central',origin:plan.topics?'topic':'preview'})));
      if (!plan.topics) ws.setupDone = true;
    }
    ws.pending = res.batch.topics
      ? ws.pending.filter(p=>!res.moved.some(m=>samePath(m.src,p.path))) : res.pending;
    this.store.save();
    if (res.batch.layout?.before && res.moved.length) {
      onProgress?.({phase:'layout',text:'正在核对桌面布局…'});
      await this.desktopLayout.place(common.journal,res.batch);
    }
    if (res.batch.summary) {
      res.batch.summary.elapsedMs=Date.now()-startTime;
      await common.journal.save();
    }
    return res;
  }

  async _confirm({workspace: id, id: itemId, targetDir, saveRule}) {
    const ws = this.requireActive(id);
    const item = ws.pending.find(p => p.id === itemId);
    if (!item) throw new Error('这一项已经处理过了');
    this.invalidate();
    const batch=this.journal(id).getBatch(item.batchId);
    if (id==='real' && batch?.layout?.phase==='waiting' && this.desktopLayout) {
      batch.layout=await this.desktopLayout.capture(ws.scanDir,batch.layout.mode,null,false,[iconId(item.path)]);
      await this.journal(id).save();
    }
    const r = await confirmPending({ workspace: this.scope(id), journal: this.journal(id), item, targetDir, saveRule });
    if (r.ok || r.item?.review || r.error === '文件已不在原处') ws.pending = ws.pending.filter(p => p.id !== itemId);
    if (r.rule) ws.rules.push(r.rule);
    else if (r.ok) this.rememberChoices(id,[{name:item.name,target:r.item.targetDir,mode:'central',origin:'pending'}]);
    this.store.save();
    if (r.ok && id==='real' && batch.layout?.before && this.desktopLayout && !this.newerLayout(batch)) {
      await this.desktopLayout.place(this.journal(id),batch);
    }
    return r;
  }

  async recheck({workspace:id,batchId,itemId,confirmLegacy}) {
    return this.exclusive(async()=>{
      this.requireActive(id);
      if (!this.batches(id).some(b=>b.id===batchId)) throw new Error('该记录不属于当前位置');
      this.invalidate();
      const result=await this.journal(id).recheck(batchId,itemId,confirmLegacy===true);
      this.reconcile();
      return result;
    });
  }

  async _undo(id,batchId,onProgress,{snapshot=false,iconsOnly=false}={}) {
    const ws = this.requireActive(id);
    const record=this.batches(id).find(b=>b.id===batchId);
    if (!record) throw new Error('这批文件不属于当前整理位置');
    const desktop=id==='real' && record.layout?.before && this.desktopLayout;
    if (iconsOnly && (!desktop || (!record.layout.only && !record.restoreStarted && !record.undo) ||
        record.items.some(it=>it.status==='moved' && !it.review))) {
      throw new Error('本批仍有文件未撤回或没有桌面布局，请重新查看记录');
    }
    this.invalidate();
    if (iconsOnly && (record.restoreStarted || record.undo)) {
      // Rechecking coordinates must not repeat file operations, remove a
      // directory, clear a pending list or change the original undo time.
      await this.desktopLayout.restore(this.journal(id),record,this.newerLayout(record),{snapshot,again:true});
      return [];
    }
    const { batch, results } = await this.journal(id).undo(batchId,onProgress,{requireReview:true});
    ws.pending = ws.pending.filter(item => item.batchId !== batchId);
    this.store.save();
    if (desktop) {
      const restored=new Set(results.filter(r=>r.ok).map(r=>r.id));
      const fresh=batch.items.filter(it=>restored.has(it.id)).map(it=>iconId(it.src));
      await this.desktopLayout.restore(this.journal(id),batch,this.newerLayout(batch),{snapshot,fresh});
    }
    return results;
  }
}

module.exports = { Scopes };
