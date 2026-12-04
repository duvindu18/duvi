<?php
/** Project case study: the text beside large stacked renders.
 * @var array  $p     the project (with "index")
 * @var int    $total number of published projects
 * @var ?array $next  next published project, or null
 */
defined('SEEDFORM') || exit;
$words = preg_split('/\s+/u', trim($p['title'])) ?: [$p['title']];
$titleLines = array_map(function ($chunk) { return implode(' ', $chunk); }, array_chunk($words, 2));
$showClient = !empty($c['site']['show_client']);
$showMaterials = !empty($c['site']['show_materials']);
// Type and year sit beside the title; the rest of the facts follow the text.
$specs = array_filter([
    'Location' => trim($p['city'] . ', ' . $p['country'], ', '), 'Area' => $p['area'],
    'Status' => $p['status'], 'Client' => $showClient ? $p['client'] : '',
], function ($v) { return (string) $v !== ''; });
$meta = array_filter([(string) $p['typology'], (string) $p['year']], 'strlen');
// The text is grouped under headings: the commission first, the images delivered last, the process between.
$paras = array_values($p['narrative']);
$n = count($paras);
$parts = [];
foreach ($paras as $i => $para) {
    $head = $i === 0 ? 'The commission' : ($i === $n - 1 ? 'The images' : ($i === 1 ? 'The process' : null));
    if ($head !== null || !$parts) $parts[] = ['head' => $head ?? 'The commission', 'texts' => []];
    $parts[count($parts) - 1]['texts'][] = $para;
}
$nextFig = $next ? cover($next) : null;
?>
<article class="case">
  <header class="case__hero">
    <div class="case__top">
      <a class="label hairline-link" href="<?= e(url('works')) ?>">← Index</a>
      <span class="label tabular"><?= e($p['index']) ?> / <?= pad2($total) ?></span>
    </div>
    <div class="case__headline">
      <h1 class="display case__title"><?= reveal($titleLines, 0.45) ?></h1>
      <?php if ($meta): ?><p class="label label--ink case__meta" data-animate style="--d:.7s"><?php foreach ($meta as $m): ?><span><?= e($m) ?></span><?php endforeach; ?></p><?php endif; ?>
    </div>
    <?php if ($p['lead'] !== ''): ?><p class="serif case__lead" data-animate style="--d:.8s"><?= e($p['lead']) ?></p><?php endif; ?>
  </header>

  <div class="case__body">
    <div class="case__text">
<?php foreach ($parts as $part): ?>
      <section class="case__part"><h2 class="label label--ink"><?= e($part['head']) ?></h2><?php foreach ($part['texts'] as $t): ?><p><?= e($t) ?></p><?php endforeach; ?></section>
<?php endforeach; ?>
      <?php if ($specs): ?><dl class="case__specs"><?php foreach ($specs as $k => $v): ?><div><dt class="label"><?= e($k) ?></dt><dd><?= e($v) ?></dd></div><?php endforeach; ?></dl><?php endif; ?>
      <?php if ($showMaterials && $p['materials']): ?>
      <div class="materials"><p class="label">Materials</p><ul><?php foreach ($p['materials'] as $m): ?><li><span class="swatch" style="background:<?= is_hex_color($m['swatch'] ?? '') ? e($m['swatch']) : '#cccccc' ?>"></span><span><?= e($m['name']) ?></span><span class="note"><?= e($m['note']) ?></span></li><?php endforeach; ?></ul></div>
      <?php endif; ?>
      <a class="label label--ink hairline-link case__link" href="<?= e(url('contact')) ?>">Discuss a similar project →</a>
    </div>
    <div class="case__plates">
<?php /* No captions under the renders: what each one shows is in its alt text. */ foreach ($p['figures'] as $i => $f): ?>
      <div class="plate">
        <div class="frame frame--hover" style="aspect-ratio:<?= (int) $f['w'] ?>/<?= (int) $f['h'] ?>"><?= img_tag($f, $p['title'] . ($f['caption'] !== '' ? ': ' . $f['caption'] : ''), $i === 0, '(min-width: 1024px) 50vw, 100vw') ?></div>
      </div>
<?php endforeach; ?>
    </div>
  </div>

<?php if ($next): ?>
  <a class="next" href="<?= e(project_url($next)) ?>" data-cursor="Next project">
    <span class="label label--ink next__label">Next project</span>
    <div class="next__pair">
      <div class="next__img"><?= $nextFig ? frame($nextFig, '', '', '(min-width: 1024px) 25vw, 100vw') : '' ?></div>
      <div class="next__text">
        <span class="display next__title"><?= e($next['title']) ?></span>
        <?php if ($next['lead'] !== ''): ?><span class="next__lead"><?= e($next['lead']) ?></span><?php endif; ?>
        <span class="label label--ink next__go">View project <i aria-hidden="true">→</i></span>
      </div>
    </div>
  </a>
<?php endif; ?>
</article>
