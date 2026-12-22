import { fitWidgetDotGridLayout } from '@/utils/timerCalculations';

describe('fitWidgetDotGridLayout', () => {
  it('на квадратной плитке заполняет ширину, а не собирает узкую колонку', () => {
    const layout = fitWidgetDotGridLayout(86, 86, 365, 'days');
    const gridWidth = layout.columns * layout.cellSize + layout.gap * Math.max(0, layout.columns - 1);
    expect(gridWidth).toBeGreaterThanOrEqual(78);
    expect(layout.cellSize).toBeGreaterThanOrEqual(3);
  });

  it('на широкой плитке оставляет ячейки крупнее прежнего минимума в 5 dp при меньшем поле', () => {
    const layout = fitWidgetDotGridLayout(238, 98, 365, 'days');
    expect(layout.cellSize).toBeGreaterThanOrEqual(6);
  });

  it('на высокой плитке держит те же крупные ячейки, что и широкая', () => {
    const tall = fitWidgetDotGridLayout(98, 238, 365, 'days');
    const wide = fitWidgetDotGridLayout(238, 98, 365, 'days');
    const rows = Math.ceil(365 / tall.columns);
    const gridHeight = rows * tall.cellSize + tall.gap * Math.max(0, rows - 1);
    const gridWidth = tall.columns * tall.cellSize + tall.gap * Math.max(0, tall.columns - 1);
    expect(tall.cellSize).toBe(wide.cellSize);
    expect(gridHeight).toBeGreaterThan(gridWidth);
  });
});
