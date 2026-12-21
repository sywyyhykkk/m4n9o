<script setup lang="ts">
import cloud from 'd3-cloud'

const props = defineProps<{ words: [string, number][] }>()
defineEmits<{ select: [word: string] }>()
const palette = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b']
interface Tag extends cloud.Word {
  text: string
  count: number
}
const tags = shallowRef<Tag[]>([])
watchEffect((cleanup) => {
  const top = props.words[0]?.[1] ?? 1
  const layout = cloud<Tag>().size([896, 600]).padding(1)
    .words(props.words.slice(0, 135).map(([text, count]) => ({ text, count })))
    .font('Impact, sans-serif').fontWeight('bold')
    .fontSize(d => 16 + 84 * Math.sqrt(d.count / top))
    .rotate(() => Math.floor(Math.random() * 3) * 45)
    .timeInterval(12)
    .on('end', (words) => { tags.value = words })
  layout.start()
  cleanup(() => layout.stop())
})
</script>

<template>
  <svg class="word-cloud" viewBox="-448 -300 896 600" aria-label="Word cloud">
    <a
      v-for="(tag, i) in tags" :key="tag.text"
      href="#" :transform="`translate(${tag.x},${tag.y}) rotate(${tag.rotate})`"
      @click.prevent="$emit('select', tag.text)"
    >
      <title>{{ tag.text }} ({{ tag.count }})</title>
      <text text-anchor="middle" :fill="palette[i % 6]" :font-size="tag.size">{{ tag.text }}</text>
    </a>
  </svg>
</template>
