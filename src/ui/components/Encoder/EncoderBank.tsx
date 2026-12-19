import {
  ENCODERS_PER_PAGE,
  formatParam,
  toNormalized,
  type ParamPage,
  type ParamSpec,
} from '../../../audio/params';
import { Button } from '../Button';
import { IconChevron } from '../icons';
import { Encoder } from './Encoder';
import styles from './EncoderBank.module.css';

const EMPTY_PAGE: (ParamSpec | null)[] = Array.from({ length: ENCODERS_PER_PAGE }, () => null);

type Props = {
  /** Capa activa, en el título de la columna de página (SONIDO, FX · grupo, PASO…). */
  layer?: string;
  pages: ParamPage[];
  pageIndex: number;
  values: Record<string, number>;
  armed: number | null;
  onPageChange: (index: number) => void;
  onArm: (index: number) => void;
  onChange: (id: string, value: number) => void;
  /** Para el display: nombre, texto y posición del parámetro tocado. */
  onTouch?: (p: { label: string; text: string; encoder: number; n: number }) => void;
  onGestureStart?: () => void;
  onGestureEnd?: () => void;
};

/** Los 8 encoders de la página actual + el selector de página. */
export function EncoderBank({
  layer = 'Página',
  pages,
  pageIndex,
  values,
  armed,
  onPageChange,
  onArm,
  onChange,
  onTouch,
  onGestureStart,
  onGestureEnd,
}: Props) {
  const page = pages[pageIndex] ?? pages[0];
  const count = pages.length;
  return (
    <div className={styles.bank}>
      <div className={styles.row}>
        {(page?.params ?? EMPTY_PAGE).map((spec, i) => (
          <Encoder
            key={spec?.id ?? `empty-${i}`}
            index={i}
            spec={spec}
            value={spec ? (values[spec.id] ?? spec.default) : 0}
            armed={armed === i}
            onArm={() => onArm(i)}
            onGestureStart={onGestureStart}
            onGestureEnd={onGestureEnd}
            onChange={(v) => {
              if (!spec) return;
              onChange(spec.id, v);
              onTouch?.({
                label: spec.label,
                text: formatParam(spec, v),
                encoder: i,
                n: toNormalized(spec, v),
              });
            }}
          />
        ))}
      </div>
      <div className={styles.page}>
        <span className={styles.title}>{layer}</span>
        <span className={styles.pageName}>{page?.name ?? '—'}</span>
        <span className={styles.pageHint}>{count ? `${pageIndex + 1}/${count}` : '0/0'} · ← →</span>
        <div className={styles.nav}>
          <Button
            className={styles.navButton}
            aria-label="Página anterior"
            disabled={pageIndex <= 0}
            onClick={() => onPageChange(pageIndex - 1)}
          >
            <IconChevron dir="left" />
          </Button>
          <Button
            className={styles.navButton}
            aria-label="Página siguiente"
            disabled={pageIndex >= count - 1}
            onClick={() => onPageChange(pageIndex + 1)}
          >
            <IconChevron dir="right" />
          </Button>
        </div>
      </div>
    </div>
  );
}
