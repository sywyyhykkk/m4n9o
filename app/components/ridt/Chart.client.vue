<script setup lang="ts">
import ApexCharts from 'apexcharts'
import type { ApexOptions } from 'apexcharts'

const props = defineProps<{ options: ApexOptions }>()
const emit = defineEmits<{ select: [point: number, series: number] }>()
const root = ref<HTMLElement>()
let chart: ApexCharts | undefined
function render() {
  chart?.destroy()
  const options = props.options
  chart = new ApexCharts(root.value, {
    dataLabels: { enabled: false },
    ...options,
    chart: {
      foreColor: '#fff',
      height: 340,
      animations: { enabled: false },
      zoom: { enabled: false },
      ...options.chart,
      events: {
        dataPointSelection: (_event: unknown, _context: unknown, item: { dataPointIndex: number, seriesIndex: number }) =>
          emit('select', item.dataPointIndex, item.seriesIndex),
      },
    },
  })
  chart.render()
}
onMounted(render)
watch(() => props.options, render)
onBeforeUnmount(() => chart?.destroy())
</script>

<template>
  <div ref="root" class="chart" />
</template>
