# 原版照片分割基线 · 0.6.1

先冻结 82 张单独核对署名许可的 [Open Images validation](https://storage.googleapis.com/openimages/web/download_v7.html) 照片，再运行原有 cutout.js，保持容差 46、长边上限 720 和原柔化逻辑。由 Node V8 加载原函数，统一用本机 Canvas 解码缩放。只计分割，不计绘图与写盘。对应 [冻结清单](../../eval/pet-cutout/manifest.jsonl) 与 [逐项记录](baseline.json)。

70 张独立测试照片的宏平均 IoU 为 0.516，Dice 0.656，前景精确率 0.616，召回 0.802，边界 F1 0.212，漏掉主体 19.8%，误留背景 40.6%。中位数 13.6 ms，P95 24.0 ms。含解码、指标与制图的运行进程峰值 192.2 MiB。

门槛为 IoU ≥ 0.80 且边界 F1 ≥ 0.55，达标 1 / 70。仅作复核优先级参考，不代表用户可用率、毛发真实质量或人工修正率。开发集另有 12 张。开发样本 21 铺满全图，背景残留与内部边界记为缺失值。所有图都有官方实例轮廓，缺少发丝级 Alpha 真值。自动诊断标出漏主体、背景残留和边界偏差，没有真人打分。

逐行编号对应本地 eval/pet-cutout 下的 images/ID.jpg、predictions/baseline/编号.png 和 comparisons/baseline/编号.png。对比板依次为原图、棋盘、白底、黑底和模拟桌面缩略图。运行 `node eval/pet-cutout/run-eval.js baseline` 生成。

|编号|集合|宠物与背景|难度|IoU|缺失|残留|边界 F1|ms|RSS MiB|自动复核建议|
|---|---|---|---|---|---|---|---|---|---|---|
|1|development|dog / couch|hard|0.537|0.8%|74.5%|0.203|26.9|75.2|background, outline|
|2|test|dog / grass|mid|0.752|4.4%|19.7%|0.262|16.7|109.7|background, outline|
|3|test|cat / hands|hard|0.598|0.9%|30.3%|0.358|18.7|128.2|background, outline|
|4|test|cat / furniture|hard|0.610|8.9%|55.1%|0.107|24.0|121.1|background, outline|
|5|test|dog / snow|hard|0.342|2.7%|20.0%|0.282|30.7|128.8|background, outline|
|6|test|cat / furniture|hard|0.399|1.0%|72.3%|0.231|12.5|120.9|background, outline|
|7|development|cat / bed|hard|0.603|35.2%|7.8%|0.202|19.2|134.1|subject, outline|
|8|test|dog / couch|hard|0.535|30.2%|46.5%|0.162|16.5|146.1|subject, background, outline|
|9|development|cat / furniture|hard|0.537|24.9%|18.2%|0.139|14.1|159.7|subject, background, outline|
|10|test|cat / foliage|hard|0.331|56.1%|22.9%|0.077|20.3|147.7|subject, background, outline|
|11|test|cat / wood|mid|0.715|18.4%|8.2%|0.281|14.3|129.7|subject, outline|
|12|test|cat / sink|hard|0.634|17.2%|10.0%|0.291|17.6|133.8|subject, outline|
|13|test|cat / bed|hard|0.901|4.2%|2.2%|0.630|22.2|137.6|过阈值|
|14|test|cat / chair|hard|0.486|46.7%|18.8%|0.117|25.8|130.4|subject, background, outline|
|15|development|cat / closeup|hard|0.888|5.2%|61.5%|0.238|6.8|134.2|background, outline|
|16|test|cat / furniture|hard|0.269|55.9%|59.9%|0.093|16.5|149.2|subject, background, outline|
|17|test|cat / bed|mid|0.363|38.7%|24.3%|0.100|18.1|153.8|subject, background, outline|
|18|test|cat / couch|hard|0.471|48.1%|33.4%|0.123|20.3|152.5|subject, background, outline|
|19|test|cat / indoors|mid|0.628|13.5%|61.3%|0.185|9.3|140.9|background, outline|
|20|test|cat / chair|hard|0.272|30.2%|58.6%|0.041|8.3|147.0|subject, background, outline|
|21|development|cat / closeup|hard|0.712|28.8%|—|—|10.4|155.3|subject|
|22|test|cat / indoors|mid|0.708|11.5%|19.7%|0.290|13.3|169.3|background, outline|
|23|test|cat / furniture|hard|0.744|6.7%|31.6%|0.236|11.3|172.7|background, outline|
|24|test|cat / bed|hard|0.284|68.8%|12.8%|0.331|24.2|157.8|subject, background, outline|
|25|test|cat / indoors|mid|0.467|49.6%|10.1%|0.311|11.4|155.9|subject, outline|
|26|test|cat / cage|hard|0.525|27.5%|23.9%|0.295|14.8|163.3|subject, background, outline|
|27|test|cat / bed|mid|0.804|8.8%|33.0%|0.370|7.1|173.0|background, outline|
|28|test|cat / plain|easy|0.941|0.8%|5.0%|0.412|16.3|178.4|outline|
|29|development|cat / furniture|hard|0.159|77.5%|41.0%|0.182|16.2|162.4|subject, background, outline|
|30|test|cat / hands|hard|0.732|11.9%|13.8%|0.361|11.5|159.6|background, outline|
|31|test|cat / foliage|hard|0.226|4.8%|49.2%|0.080|17.6|167.0|background, outline|
|32|test|cat / bed|mid|0.358|0.0%|100.0%|0.000|6.1|181.0|background, outline, opaque|
|33|test|cat / couch|hard|0.277|51.0%|23.2%|0.085|22.2|158.8|subject, background, outline|
|34|test|cat / cubby|hard|0.438|0.3%|36.1%|0.091|14.9|160.5|background, outline|
|35|test|cat / bed|hard|0.217|0.0%|85.5%|0.042|4.4|161.2|background, outline|
|36|test|cat / bed|hard|0.461|1.0%|73.3%|0.180|8.7|174.4|background, outline|
|37|test|cat / fence|hard|0.591|1.1%|62.2%|0.297|7.0|179.1|background, outline|
|38|test|cat / bed|hard|0.567|33.3%|64.4%|0.142|11.6|148.4|subject, background, outline|
|39|test|cat / indoors|easy|0.398|54.6%|6.6%|0.260|18.2|161.0|subject, outline|
|40|test|cat / bed|hard|0.562|33.7%|44.1%|0.095|12.2|154.6|subject, background, outline|
|41|test|cat / outdoors|hard|0.193|4.2%|85.7%|0.075|6.0|164.9|background, outline|
|42|test|cat / indoors|mid|0.793|0.4%|47.9%|0.345|8.0|173.3|background, outline|
|43|development|cat / closeup|hard|0.769|16.2%|37.1%|0.097|6.0|155.7|subject, background, outline|
|44|test|cat / bed|hard|0.849|0.2%|32.3%|0.299|5.5|152.6|background, outline|
|45|test|cat / bed|mid|0.653|17.7%|14.5%|0.229|22.1|166.3|subject, background, outline|
|46|test|cat / indoors|mid|0.653|1.1%|58.1%|0.296|9.5|172.3|background, outline|
|47|test|cat / wood|mid|0.327|37.5%|24.7%|0.301|17.4|170.3|subject, background, outline|
|48|test|cat / light|easy|0.733|0.3%|22.4%|0.302|13.0|149.2|background, outline|
|49|test|dog / snow|hard|0.069|53.1%|51.5%|0.246|15.8|160.3|subject, background, outline|
|50|test|dog / street|mid|0.626|0.1%|74.5%|0.037|5.6|168.0|background, outline|
|51|development|dog / outdoors|hard|0.425|49.1%|17.0%|0.171|18.3|143.0|subject, background, outline|
|52|test|dog / hands|hard|0.541|0.1%|67.2%|0.077|6.3|155.9|background, outline|
|53|test|dog / bed|hard|0.328|57.7%|11.7%|0.236|21.4|157.8|subject, outline|
|55|test|dog / park|easy|0.497|31.3%|39.3%|0.218|9.3|161.0|subject, background, outline|
|56|test|dog / paving|hard|0.383|10.7%|49.5%|0.210|20.0|161.0|background, outline|
|57|test|dog / park|easy|0.426|53.2%|26.6%|0.185|12.6|142.9|subject, background, outline|
|58|test|dog / furniture|hard|0.289|0.0%|96.1%|0.036|3.7|148.6|background, outline|
|59|test|dog / indoors|mid|0.599|34.0%|32.0%|0.150|13.6|165.3|subject, background, outline|
|60|development|dog / closeup|mid|0.899|9.7%|99.8%|0.083|7.3|162.2|background, outline|
|62|test|dog / grass|mid|0.443|3.3%|50.8%|0.176|19.0|176.4|background, outline|
|63|test|dog / hands|hard|0.479|42.5%|46.9%|0.126|13.5|152.8|subject, background, outline|
|64|test|dog / grass|hard|0.278|1.1%|41.2%|0.119|17.7|144.4|background, outline|
|65|test|dog / couch|hard|0.720|22.8%|6.1%|0.292|14.8|154.1|subject, outline|
|66|test|dog / paving|mid|0.788|14.3%|10.0%|0.181|13.7|159.3|outline|
|67|development|dog / sky|hard|0.402|21.7%|15.2%|0.110|16.1|170.0|subject, background, outline|
|68|test|dog / outdoors|mid|0.468|0.3%|79.6%|0.026|6.7|176.2|background, outline|
|69|test|dog / park|mid|0.567|18.0%|100.0%|0.258|6.5|151.1|subject, background, outline|
|70|test|dog / chair|mid|0.741|1.3%|17.6%|0.319|14.8|160.3|background, outline|
|71|test|dog / park|easy|0.505|48.7%|3.3%|0.059|14.5|167.7|subject, outline|
|72|development|dog / grass|mid|0.293|0.4%|82.9%|0.089|6.3|169.5|background, outline|
|73|test|dog / closeup|mid|0.834|15.2%|6.6%|0.176|8.2|175.9|subject, outline|
|74|test|dog / indoors|mid|0.503|4.7%|87.0%|0.092|7.0|151.6|background, outline|
|76|test|dog / foliage|hard|0.262|14.0%|94.4%|0.171|5.7|161.7|background, outline|
|79|test|dog / street|hard|0.229|2.8%|81.8%|0.108|9.4|177.0|background, outline|
|80|test|dog / studio|hard|0.058|89.3%|12.0%|0.368|21.2|171.9|subject, outline|
|82|test|dog / dark|hard|0.797|18.5%|1.5%|0.499|14.5|176.1|subject, outline|
|83|test|dog / hands|mid|0.445|27.2%|50.7%|0.344|14.2|172.5|subject, background, outline|
|84|test|dog / grass|mid|0.473|7.6%|13.3%|0.111|19.5|147.9|background, outline|
|85|development|dog / grass|hard|0.563|2.9%|31.5%|0.152|15.4|163.0|background, outline|
|86|test|dog / street|mid|0.751|0.0%|64.9%|0.432|6.4|186.2|background, outline|
|87|test|dog / foliage|hard|0.653|1.7%|30.3%|0.242|11.2|178.5|background, outline|
|88|test|dog / couch|mid|0.588|5.1%|71.0%|0.270|9.8|160.6|background, outline|
