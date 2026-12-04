<?php
/** Home: intro, image mosaic, chapter title, project panels / cards, link to the index.
 * @var array $c       all content
 * @var array $projects published projects
 * @var array $columns  three mosaic columns of [project, figure]
 */
defined('SEEDFORM') || exit;
$site = $c['site'];
$home = $c['home'];
$run = $home['marquee'] !== '' ? str_repeat(rtrim(tokens($home['marquee'])) . ' ', 3) : '';
$experience = years_experience();
?>
<section class="home" aria-label="Selected works">
  <div class="track" data-track>

    <div class="panel intro" data-snap>
      <p class="label" data-animate="fade" style="--d:.6s"><?= txt($home['kicker']) ?></p>
      <h1 class="display"><?= reveal($home['headline'], 0.15, true) ?></h1>
      <div class="intro__facts" data-animate style="--d:.7s">
        <div class="intro__lead">
          <p><?= txt($site['description']) ?></p>
          <?= start_button() ?>
        </div>
        <dl>
          <?php if ($site['founded'] !== ''): ?><dt class="label">Founded</dt><dd><?= e($site['founded']) ?></dd><?php endif; ?>
          <?php if ($site['based'] !== ''): ?><dt class="label">Based</dt><dd><?= e($site['based']) ?></dd><?php endif; ?>
          <?php if ($experience): ?><dt class="label">Experience</dt><dd><?= $experience ?> year<?= $experience === 1 ? '' : 's' ?></dd><?php endif; ?>
          <?php if ($home['practice'] !== ''): ?><dt class="label"><?= e($home['practice_label'] ?: 'Practice') ?></dt><dd><?= txt($home['practice']) ?></dd><?php endif; ?>
        </dl>
      </div>
    </div>

<?php if ($columns): ?>
    <div class="panel mosaic" data-snap data-mosaic>
      <div class="mosaic__grid"><?php foreach ($columns as $ci => $col): ?><div class="mosaic__col" data-col="<?= $ci ?>"><?php foreach ($col as [$p, $fig]): ?><a href="<?= e(project_url($p)) ?>" data-cursor="<?= e($p['title']) ?>"><?= frame($fig, $p['title'] . ($fig['caption'] !== '' ? ': ' . $fig['caption'] : ''), 'frame--hover', '(min-width: 1024px) 40vw, 75vw', true) ?></a><?php endforeach; ?></div><?php endforeach; ?></div>
    </div>
<?php endif; ?>

    <div class="panel chapter" data-snap>
      <?php if ($run !== ''): ?><div class="chapter__run"><p class="sr-only"><?= e(tokens($home['marquee'])) ?></p><div class="marquee marquee--l" style="--dur:40s" aria-hidden="true"><span class="label"><?= e($run) ?></span><span class="label"><?= e($run) ?></span></div></div><?php else: ?><div></div><?php endif; ?>
      <div class="chapter__body">
        <h2 class="chapter__big"><?= e($home['chapter_word']) ?></h2>
        <div class="chapter__row">
          <p class="chapter__num"><?= txt($home['chapter_number']) ?></p>
          <p><?= txt($home['chapter_text']) ?></p>
        </div>
      </div>
      <div class="chapter__foot"><span class="label"><?= count($projects) ?> project<?= count($projects) === 1 ? '' : 's' ?></span></div>
    </div>

    <div class="panels" data-panels>
<?php foreach ($projects as $i => $p): $fig = cover($p); ?>
      <a class="p-panel<?= $i === 0 ? ' is-active' : '' ?>" href="<?= e(project_url($p)) ?>" data-snap data-cursor="View project">
        <div class="p-panel__media" aria-hidden="true"><?= $fig ? frame($fig, '', '', '75vh') : '' ?></div>
        <div class="p-panel__body">
          <div class="p-panel__num"><strong><?= e($p['index']) ?></strong><small>’<?= e(substr((string) $p['year'], -2)) ?></small></div>
          <div class="p-panel__meta"><b><?= e($p['city']) ?> / <?= e($p['country']) ?></b><br><?= e($p['typology']) ?><br><?= e($p['year']) ?></div>
          <h3 class="p-panel__title"><?= e($p['title']) ?></h3>
          <div class="p-panel__foot">
            <span class="p-panel__status"><?= e($p['status']) ?></span>
            <span class="p-panel__cta">See project <i>→</i></span>
          </div>
        </div>
      </a>
<?php endforeach; ?>
    </div>

    <div class="cards">
<?php foreach ($projects as $p): $fig = cover($p); ?>
      <a class="card" href="<?= e(project_url($p)) ?>">
        <div class="frame" style="aspect-ratio:4/5"><?= $fig ? img_tag($fig, $p['title'], false, '(min-width: 640px) 50vw, 100vw') : '' ?></div>
        <div class="card__head"><h3 class="serif"><?= e($p['title']) ?></h3><span class="label"><?= e($p['year']) ?></span></div>
        <p class="label"><?= e(implode(', ', array_filter([$p['typology'], $p['city'], $p['country']], 'strlen'))) ?></p>
      </a>
<?php endforeach; ?>
    </div>

    <div class="panel end" data-snap>
      <p class="label">Continue</p>
      <a class="serif" href="<?= e(url('works')) ?>" data-cursor="Open index">The full<br><em>index</em><span class="arrow">→</span></a>
      <p class="tiny"><?= txt($home['end_text']) ?></p>
    </div>
  </div>

  <div class="track-foot">
    <span class="label">Scroll or use ← →</span>
    <div class="progress"><i data-progress></i></div>
    <div class="track-foot__btns">
      <button class="round-btn" type="button" aria-label="Previous" data-prev>←</button>
      <button class="round-btn" type="button" aria-label="Next" data-next>→</button>
    </div>
  </div>
</section>
