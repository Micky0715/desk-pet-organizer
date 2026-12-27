# Choose where files go · 预览和归档

![Preview of the synthetic folder](../media/organizer.png)

## Scope and review · 范围与核对

- Pick **我的桌面** or **选择文件夹…**. The location bar shows the actual source. Each has separate rules, history, pending files, preferences and destinations. **最近使用** reopens a previous folder. Sample mode does not replace the last real source.
- Only loose files at the top level are eligible. Existing directories, shortcuts, links, hidden or system items, incomplete downloads and public-desktop entries are outside file moves. Visible icons follow the chosen [desktop layout](desktop-layout.md).
- A preview is read-only and may start as you enter the page. Changing location or adding files requires a fresh preview. Search by filename, destination or reason. Filtering alone leaves hidden checks intact. Use **仅选筛选结果** to limit the selection. Hover over truncated paths to read them.
- In v0.6.0, **改去向** assigns one directory to the selected entries, including checked review items. Canceling the directory dialog keeps the earlier plan. Unticked suggestions remain at source. The confirmation lists actual target names, including existing-name suffixes like `Report (2).docx`. A new conflict after preview blocks the move.

选择系统桌面或指定文件夹，先在位置栏核对路径。规则、目标、待确认、偏好和记录按来源隔离。「最近使用」可切回之前的来源。重启回到最近的真实位置。只整理当前层的散文件，跳过文件夹、公共桌面项目、快捷方式、链接、隐藏项、系统项及未下载完成的文件。

进入页面可自动开始只读预览。切换位置或新增文件后重新预览。「建议归档」看目标和理由，「待确认」看冲突，「保留原位」看未勾选项，「已跳过」看原因。悬停查看完整路径。**搜索不会清除其他勾选**，只处理搜索结果时请点「仅选筛选结果」。v0.6.0 可在建议或待确认列表选中多项后点「改去向」。取消选择目录会保留原计划。预览时已有同名文件会显示新名称，如「报告 (2).docx」。预览后才出现的同名文件会阻止此次移动。

## One archive · 集中归档

By default the archive lives in **桌宠整理** or your chosen root. Edit enabled conditions and destinations in **分类规则**. Review rules outside the archive carefully. These are unchecked by default. The **按类型补充分类** switch applies to unmatched common types such as spreadsheets, photos, documents, archives, media and installers. Unclear results stay for review. A saved rule still requires confirming a future batch.

默认在「桌宠整理」或上次指定的归档根目录下分类。到「分类规则」编辑关键词、适用字段、扩展名和目标目录。指向根目录外的规则默认不勾选。「整理选项 → 按类型补充分类」适用于未命中规则的常见表格、文档、图片、压缩包、音视频和安装包。用户本次改选优先，其后才是明确规则、已同意的偏好和兜底建议。存在歧义时留在原处。在「待确认」中可改选目录或另存显式规则。保存规则不会绕过下一批的确认。

## Topic folders · 按主题归档

![Actual topic preview with synthetic input](../media/topic-preview.png)

1. Select **按主题归档**. Suggested groups need at least two related files. They start unchecked. Files may share project codes, title phrases, filename prefixes or dictionary terms. Time proximity only supports existing evidence. A competing code can block a group.
2. Review the reasons. Use **添加文件** or **自定义主题** to move a file between groups. A file has only one proposed destination. Edit the group name. **核对主题** shows the exact folders in the source. Approve reuse of an existing directory separately.
3. **返回预览** lets you revise the selection. **确认归档** creates the necessary folders and files the checked items. The next batch defaults to centralized filing.

选择「按主题归档」。两个或更多文件共享有效线索才会建议分组，初始都不勾选。例如预算表和会议纪要都提到 A102，可以勾选后改名为「项目 A102」。展开核对证据，使用「添加文件」或「自定义主题」调整归属，同一文件只会有一个去向。点「核对主题」可看本层将生成的文件夹，使用已有目录要另行同意。点「返回预览」可继续改，点「确认归档」才会创建目录并移动文件。下批默认集中归档。

## Local evidence and memory · 本机证据与偏好

Text PDFs, DOCX, XLSX and text files use limited extracts. A first pass can read one PDF page or five rows in one sheet. A deeper pass is still bounded. Enable OCR for screenshots and scanned PDF pages in topic options if needed. Central rules that search content can also use OCR. Unreadable evidence and conflicting project codes can require a person. Confidence labels describe rule evidence, without a probability estimate.

在本机读取有限的首页、标题、表头或正文。必要时扩读，PDF 文本最多前 5 页，扫描件识别最多前 3 页。按主题归档时可在整理选项勾选图片文字识别，集中归档的内容规则也可能用到 OCR。项目编号、明确名称、前缀、同组支持和词典共同判断。相近时间只作辅助。读取失败、多个相互冲突的编号等情况会要求人工核对。建议等级表示证据强弱，不等于统计概率。

In v0.6.0 repeated manual corrections may lead to **记住这个偏好**. Accept to use a filename keyword for that location and mode. Under Settings, edit or delete a preference, clear local observations, disable learning or pause use. The topic dictionary accepts synonyms and exclusions. No preference stores document bodies.

v0.6.0 至少两次相同改选后才可能提示「记住这个偏好」，同意后在当前来源和对应模式使用。到「设置 → 当前位置的偏好」可查看关键词、去向、来源和次数，修改、删除或清空。关闭询问会清除未确认的习惯，关闭使用会暂停已确认的偏好。「编辑主题词典」可改名称、关键词、同义词及排除词。偏好不存正文。

[Watch it work · 整理片段](../media/organize.gif) · [Recovery · 撤回](recovery.md)

[English home](../../README.md) · [中文首页](../../README.zh-CN.md)
