<template>
  <div v-loading="loading">
    <el-page-header @back="$router.push(`/projects/${projectId}`)">
      <template #content>
        <span style="font-weight:600">{{ project.name }} - 项目驾驶舱</span>
      </template>
    </el-page-header>

    <el-tabs v-model="activeTab" style="margin-top:20px">
      <!-- Tab 1: 健康分 & 风险雷达 -->
      <el-tab-pane label="健康诊断" name="health">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-card class="score-card">
              <div class="score-circle" :style="{ borderColor: scoreColor }">
                <div class="score-value" :style="{ color: scoreColor }">{{ health.score ?? '-' }}</div>
                <div class="score-label">项目健康分</div>
              </div>
              <div class="score-details" v-if="health.details">
                <div class="detail-item" v-for="(v, k) in detailItems" :key="k">
                  <span class="detail-label">{{ v.label }}</span>
                  <el-progress :percentage="v.value" :stroke-width="8" :color="v.value > 50 ? '#f56c6c' : v.value > 25 ? '#e6a23c' : '#67c23a'" />
                </div>
              </div>
            </el-card>
          </el-col>
          <el-col :span="16">
            <el-card>
              <template #header>风险雷达</template>
              <div ref="radarChartRef" style="height:320px" />
            </el-card>
          </el-col>
        </el-row>

        <el-card style="margin-top:16px" v-if="health.details">
          <template #header>风险来源详情</template>
          <el-collapse>
            <el-collapse-item v-for="item in sourceSections" :key="item.key" :title="`${item.label}（${item.count}项）`">
              <el-tag v-for="s in item.sources" :key="s.id" size="small" style="margin:4px" @click="goToTask(s.id)">
                {{ s.title || `任务#${s.id}` }}
              </el-tag>
              <el-empty v-if="item.sources.length===0" description="暂无" :image-size="40" />
            </el-collapse-item>
          </el-collapse>
        </el-card>

        <el-card style="margin-top:16px" v-if="health.history?.length">
          <template #header>健康分趋势</template>
          <div ref="healthTrendRef" style="height:200px" />
        </el-card>
      </el-tab-pane>

      <!-- Tab 2: 成员负载 -->
      <el-tab-pane label="成员负载" name="load">
        <el-row :gutter="16">
          <el-col :span="14">
            <el-card>
              <template #header>成员负载柱状图</template>
              <div ref="loadChartRef" style="height:320px" />
            </el-card>
          </el-col>
          <el-col :span="10">
            <el-card>
              <template #header>负载热力图</template>
              <div class="heatmap">
                <div v-for="m in memberLoad" :key="m.user_id" class="heat-cell" :style="{ background: heatColor(m.load_index) }">
                  <div class="heat-name">{{ m.username }}</div>
                  <div class="heat-val">{{ m.load_index }}</div>
                </div>
              </div>
            </el-card>
          </el-col>
        </el-row>
        <el-card style="margin-top:16px">
          <template #header>成员负载详情</template>
          <el-table :data="memberLoad" stripe>
            <el-table-column prop="username" label="成员" width="100" />
            <el-table-column prop="total_tasks" label="总任务" width="70" />
            <el-table-column prop="in_progress" label="进行中" width="70" />
            <el-table-column prop="urgent" label="高优先级" width="80" />
            <el-table-column prop="near_deadline" label="临近截止" width="80" />
            <el-table-column prop="overdue" label="已延期" width="70" />
            <el-table-column prop="blocked" label="已阻塞" width="70" />
            <el-table-column prop="load_index" label="负载指数" width="80" />
            <el-table-column label="状态" width="100">
              <template #default="{ row }">
                <el-tag :type="row.is_overloaded ? 'danger' : row.load_index >= 10 ? 'warning' : 'success'" size="small">
                  {{ row.is_overloaded ? '过载' : row.load_index >= 10 ? '较高' : '正常' }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>

      <!-- Tab 3: 任务清晰度 -->
      <el-tab-pane label="任务清晰度" name="clarity">
        <el-row :gutter="16" style="margin-bottom:16px">
          <el-col :span="6">
            <el-card class="stat-card">
              <div class="label">平均清晰度</div>
              <div class="value" :style="{ color: taskClarity.avg_clarity >= 70 ? '#67c23a' : taskClarity.avg_clarity >= 40 ? '#e6a23c' : '#f56c6c' }">
                {{ taskClarity.avg_clarity ?? '-' }}
              </div>
            </el-card>
          </el-col>
          <el-col :span="6">
            <el-card class="stat-card">
              <div class="label">低清晰度任务</div>
              <div class="value" style="color:#f56c6c">{{ lowClarityCount }}</div>
            </el-card>
          </el-col>
        </el-row>
        <el-card>
          <template #header>任务清晰度列表</template>
          <el-table :data="taskClarity.tasks || []" stripe>
            <el-table-column prop="title" label="任务" />
            <el-table-column label="清晰度" width="120">
              <template #default="{ row }">
                <el-progress :percentage="row.clarity_score" :stroke-width="10"
                  :color="row.clarity_score >= 70 ? '#67c23a' : row.clarity_score >= 40 ? '#e6a23c' : '#f56c6c'" />
              </template>
            </el-table-column>
            <el-table-column label="缺失项" width="200">
              <template #default="{ row }">
                <el-tag v-for="d in row.deductions" :key="d.item" size="small" type="warning" style="margin:2px">{{ d.item }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="80">
              <template #default="{ row }">
                <el-button type="primary" link @click="goToTask(row.id)">查看</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>

      <!-- Tab 4: 协作债务 -->
      <el-tab-pane label="协作债务" name="debt">
        <el-row :gutter="16" style="margin-bottom:16px">
          <el-col :span="6">
            <el-card class="stat-card">
              <div class="label">债务分数</div>
              <div class="value" :style="{ color: debt.debt_score <= 5 ? '#67c23a' : debt.debt_score <= 15 ? '#e6a23c' : '#f56c6c' }">
                {{ debt.debt_score ?? 0 }}
              </div>
            </el-card>
          </el-col>
          <el-col :span="4" v-for="d in debtItems" :key="d.key">
            <el-card class="stat-card">
              <div class="label">{{ d.label }}</div>
              <div class="value">{{ debt[d.key] ?? 0 }}</div>
            </el-card>
          </el-col>
        </el-row>

        <el-card v-if="debt.history?.length" style="margin-bottom:16px">
          <template #header>债务趋势</template>
          <div ref="debtTrendRef" style="height:200px" />
        </el-card>

        <el-card>
          <template #header>债务来源追溯</template>
          <el-collapse>
            <el-collapse-item v-for="section in debtSections" :key="section.key" :title="`${section.label}（${section.count}项）`">
              <el-tag v-for="item in section.items" :key="item.id||item.task_id" size="small" style="margin:4px" @click="goToTask(item.id||item.task_id)">
                {{ item.title || `任务#${item.task_id||item.id}` }}
              </el-tag>
              <el-empty v-if="section.items.length===0" description="暂无" :image-size="40" />
            </el-collapse-item>
          </el-collapse>
        </el-card>
      </el-tab-pane>

      <!-- Tab 5: 关键路径 -->
      <el-tab-pane label="关键路径" name="critical">
        <el-row :gutter="16" style="margin-bottom:16px">
          <el-col :span="6">
            <el-card class="stat-card">
              <div class="label">关键路径长度</div>
              <div class="value">{{ criticalPath.critical_path_length ?? '-' }}</div>
            </el-card>
          </el-col>
          <el-col :span="6">
            <el-card class="stat-card">
              <div class="label">关键任务数</div>
              <div class="value">{{ (criticalPath.critical_tasks||[]).length }}</div>
            </el-card>
          </el-col>
          <el-col :span="6">
            <el-card class="stat-card">
              <div class="label">活跃任务总数</div>
              <div class="value">{{ criticalPath.total_active_tasks ?? '-' }}</div>
            </el-card>
          </el-col>
        </el-row>
        <el-card>
          <template #header>关键路径任务</template>
          <el-table :data="criticalPath.critical_tasks || []" stripe row-class-name="critical-row">
            <el-table-column prop="title" label="任务" />
            <el-table-column prop="status" label="状态" width="100">
              <template #default="{ row }"><el-tag :type="row.status==='OVERDUE'?'danger':row.status==='IN_PROGRESS'?'warning':''" size="small">{{ row.status }}</el-tag></template>
            </el-table-column>
            <el-table-column prop="priority" label="优先级" width="80">
              <template #default="{ row }"><el-tag size="small">{{ row.priority }}</el-tag></template>
            </el-table-column>
            <el-table-column label="截止时间" width="160">
              <template #default="{ row }">{{ row.due_date?.slice(0,16).replace('T',' ') || '-' }}</template>
            </el-table-column>
            <el-table-column label="影响传播" width="100">
              <template #default="{ row }">
                <el-button type="primary" link @click="showImpact(row)">分析</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>

        <el-dialog v-model="showImpactDialog" title="影响传播分析" width="600px">
          <div v-if="impactResult">
            <p><strong>受影响任务：</strong>{{ impactResult.affected_tasks?.length || 0 }}个</p>
            <el-table :data="impactResult.affected_tasks||[]" stripe size="small" style="margin:8px 0">
              <el-table-column prop="title" label="任务" />
              <el-table-column prop="status" label="状态" width="100" />
            </el-table>
            <p><strong>解锁任务：</strong>{{ impactResult.unlocked_tasks?.length || 0 }}个</p>
            <el-table :data="impactResult.unlocked_tasks||[]" stripe size="small" style="margin:8px 0">
              <el-table-column prop="title" label="任务" />
              <el-table-column prop="status" label="状态" width="100" />
            </el-table>
          </div>
        </el-dialog>
      </el-tab-pane>

      <!-- Tab 6: 自适应建议 -->
      <el-tab-pane label="编排建议" name="suggestions">
        <el-card>
          <template #header>
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span>系统建议（{{ (suggestions||[]).filter(s=>s.status==='PENDING').length }}条待处理）</span>
              <el-button size="small" @click="refreshSuggestions" :loading="suggestionsLoading">刷新建议</el-button>
            </div>
          </template>
          <div v-if="suggestions?.length === 0">
            <el-empty description="暂无建议" />
          </div>
          <div v-for="s in suggestions" :key="s.id" class="suggestion-item">
            <div class="suggestion-header">
              <el-tag size="small" :type="s.status==='APPLIED'?'success':s.status==='IGNORED'?'info':''">{{ typeLabel(s.type) }}</el-tag>
              <span class="suggestion-title">{{ s.title }}</span>
              <el-tag v-if="s.status!=='PENDING'" size="small" :type="s.status==='APPLIED'?'success':'info'">{{ s.status==='APPLIED'?'已采纳':'已忽略' }}</el-tag>
            </div>
            <p class="suggestion-reason">{{ s.reason }}</p>
            <div class="suggestion-actions" v-if="s.status==='PENDING' && isLeader">
              <el-button type="primary" size="small" @click="applySuggestion(s)">采纳</el-button>
              <el-button size="small" @click="ignoreSuggestion(s)">忽略</el-button>
            </div>
          </div>
        </el-card>
      </el-tab-pane>

      <!-- Tab 7: 沙盘推演 -->
      <el-tab-pane label="沙盘推演" name="simulation">
        <el-card>
          <template #header>选择推演类型</template>
          <el-form :model="simForm" label-width="120px">
            <el-form-item label="推演类型">
              <el-select v-model="simForm.type" style="width:100%" @change="onSimTypeChange">
                <el-option label="任务延期推演" value="TASK_DELAY" />
                <el-option label="成员不可用推演" value="MEMBER_UNAVAILABLE" />
                <el-option label="新增紧急任务推演" value="URGENT_TASK" />
                <el-option label="压缩截止时间推演" value="COMPRESS_DEADLINE" />
                <el-option label="延后低优先级推演" value="DEFER_LOW_PRIORITY" />
              </el-select>
            </el-form-item>

            <el-form-item v-if="simForm.type==='TASK_DELAY'" label="选择任务">
              <el-select v-model="simForm.params.taskId" style="width:100%">
                <el-option v-for="t in activeTasks" :key="t.id" :label="t.title" :value="t.id" />
              </el-select>
            </el-form-item>
            <el-form-item v-if="simForm.type==='TASK_DELAY'" label="延期天数">
              <el-input-number v-model="simForm.params.delayDays" :min="1" :max="30" />
            </el-form-item>

            <el-form-item v-if="simForm.type==='MEMBER_UNAVAILABLE'" label="选择成员">
              <el-select v-model="simForm.params.userId" style="width:100%">
                <el-option v-for="m in project.members" :key="m.user_id" :label="m.username" :value="m.user_id" />
              </el-select>
            </el-form-item>
            <el-form-item v-if="simForm.type==='MEMBER_UNAVAILABLE'" label="不可用天数">
              <el-input-number v-model="simForm.params.days" :min="1" :max="30" />
            </el-form-item>

            <el-form-item v-if="simForm.type==='URGENT_TASK'" label="任务名称">
              <el-input v-model="simForm.params.title" />
            </el-form-item>
            <el-form-item v-if="simForm.type==='URGENT_TASK'" label="负责人">
              <el-select v-model="simForm.params.assigneeId" style="width:100%" clearable>
                <el-option v-for="m in project.members" :key="m.user_id" :label="m.username" :value="m.user_id" />
              </el-select>
            </el-form-item>

            <el-form-item v-if="simForm.type==='COMPRESS_DEADLINE'" label="提前天数">
              <el-input-number v-model="simForm.params.days" :min="1" :max="60" />
            </el-form-item>

            <el-form-item>
              <el-button type="primary" @click="runSim" :loading="simLoading">执行推演</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card v-if="simResult" style="margin-top:16px">
          <template #header>推演结果</template>
          <p style="margin-bottom:12px;font-size:15px">{{ simResult.description }}</p>
          <el-row :gutter="16" style="margin-bottom:16px">
            <el-col :span="8">
              <el-card class="stat-card">
                <div class="label">健康分变化</div>
                <div class="value">
                  {{ simResult.health_change?.from }} → {{ simResult.health_change?.to }}
                  <el-tag :type="simResult.health_change?.delta < 0 ? 'danger' : 'success'" size="small" style="margin-left:4px">
                    {{ simResult.health_change?.delta > 0 ? '+' : '' }}{{ simResult.health_change?.delta }}
                  </el-tag>
                </div>
              </el-card>
            </el-col>
            <el-col :span="8">
              <el-card class="stat-card">
                <div class="label">受影响任务</div>
                <div class="value">{{ simResult.affected_tasks?.length || 0 }}</div>
              </el-card>
            </el-col>
            <el-col :span="8">
              <el-card class="stat-card">
                <div class="label">受影响成员</div>
                <div class="value">{{ simResult.affected_members?.length || 0 }}</div>
              </el-card>
            </el-col>
          </el-row>

          <div v-if="simResult.new_risks?.length" style="margin-bottom:12px">
            <h4>新增风险</h4>
            <el-tag v-for="(r,i) in simResult.new_risks" :key="i" type="danger" style="margin:4px">{{ r.description }}</el-tag>
          </div>
          <div v-if="simResult.recommendations?.length">
            <h4>推荐方案</h4>
            <ul>
              <li v-for="(r,i) in simResult.recommendations" :key="i">{{ r }}</li>
            </ul>
          </div>

          <el-table v-if="simResult.affected_tasks?.length" :data="simResult.affected_tasks" stripe size="small" style="margin-top:12px">
            <el-table-column prop="title" label="受影响任务" />
            <el-table-column prop="status" label="状态" width="100" />
          </el-table>
        </el-card>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch, nextTick, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import * as echarts from 'echarts'
import { projectApi, suggestionApi, taskApi } from '../api'
import { useUserStore } from '../stores/user'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const projectId = computed(() => route.params.id)
const loading = ref(false)
const project = ref({})
const activeTab = ref('health')

// Health
const health = ref({})
const detailItems = computed(() => {
  const d = health.value.details || {}
  return [
    { label: '延期任务占比', value: d.overdue_ratio || 0 },
    { label: '阻塞任务占比', value: d.blocked_ratio || 0 },
    { label: '停滞任务占比', value: d.stagnant_ratio || 0 },
    { label: '负载不均系数', value: d.load_imbalance || 0 },
    { label: '临近截止占比', value: d.deadline_ratio || 0 },
    { label: '未验收占比', value: d.unverified_ratio || 0 },
  ]
})
const sourceSections = computed(() => {
  const d = health.value.details || {}
  return [
    { key:'overdue', label:'延期任务', count:(d.overdue_tasks||[]).length, sources:d.overdue_tasks||[] },
    { key:'blocked', label:'阻塞任务', count:(d.blocked_tasks||[]).length, sources:d.blocked_tasks||[] },
    { key:'stagnant', label:'停滞任务', count:(d.stagnant_tasks||[]).length, sources:d.stagnant_tasks||[] },
    { key:'deadline', label:'临近截止', count:(d.near_deadline_tasks||[]).length, sources:d.near_deadline_tasks||[] },
  ]
})
const scoreColor = computed(() => {
  const s = health.value.score
  if (s >= 70) return '#67c23a'
  if (s >= 40) return '#e6a23c'
  return '#f56c6c'
})

// Risk radar
const radarChartRef = ref(null)
const healthTrendRef = ref(null)
let radarChart = null
let healthTrendChart = null

// Member load
const memberLoad = ref([])
const loadChartRef = ref(null)
let loadChart = null
function heatColor(idx) {
  if (idx >= 15) return '#f56c6c'
  if (idx >= 10) return '#e6a23c'
  if (idx >= 5) return '#409eff'
  return '#67c23a'
}

// Task clarity
const taskClarity = ref({ tasks: [], avg_clarity: 100 })
const lowClarityCount = computed(() => (taskClarity.value.tasks || []).filter(t => t.clarity_score < 60).length)

// Collaboration debt
const debt = ref({})
const debtItems = [
  { key: 'stagnant_tasks', label: '停滞任务' },
  { key: 'unanswered_questions', label: '未回复问题' },
  { key: 'unassigned_tasks', label: '无负责人' },
  { key: 'blocked_unhandled', label: '阻塞未处理' },
  { key: 'missing_deliverables', label: '缺少交付物' },
]
const debtSections = computed(() => {
  const d = debt.value.detail || {}
  return [
    { key:'stagnant', label:'停滞任务', count:(d.stagnant||[]).length, items:d.stagnant||[] },
    { key:'unanswered', label:'未回复问题', count:(d.unanswered||[]).length, items:d.unanswered||[] },
    { key:'unassigned', label:'无负责人任务', count:(d.unassigned||[]).length, items:d.unassigned||[] },
    { key:'blocked', label:'阻塞未处理', count:(d.blocked_unhandled||[]).length, items:d.blocked_unhandled||[] },
    { key:'deliverables', label:'缺少交付物', count:(d.missing_deliverables||[]).length, items:d.missing_deliverables||[] },
  ]
})
const debtTrendRef = ref(null)
let debtTrendChart = null

// Critical path
const criticalPath = ref({})
const showImpactDialog = ref(false)
const impactResult = ref(null)

// Suggestions
const suggestions = ref([])
const suggestionsLoading = ref(false)
const isLeader = computed(() => {
  const members = project.value.members || []
  const me = members.find(m => m.user_id === userStore.userInfo?.id)
  return me?.role === 'leader' || project.value.owner_id === userStore.userInfo?.id
})

// Simulation
const activeTasks = ref([])
const simForm = ref({ type: 'TASK_DELAY', params: { taskId: null, delayDays: 3, userId: null, days: 3, title: '', assigneeId: null } })
const simResult = ref(null)
const simLoading = ref(false)

function typeLabel(type) {
  const map = { REASSIGN:'分配负责人', ADJUST_DEADLINE:'调整截止', SPLIT:'拆分任务', RAISE_PRIORITY:'提高优先级',
    FOCUS_CRITICAL:'关键路径', DEFER_LOW:'延后任务', ADD_ACCEPTANCE:'补充验收', BALANCE_LOAD:'负载均衡' }
  return map[type] || type
}

function goToTask(id) { if (id) router.push(`/projects/${projectId.value}?task=${id}`) }

async function loadProject() {
  try { project.value = await projectApi.get(projectId.value) } catch {}
}

async function loadHealth() {
  try {
    health.value = await projectApi.health(projectId.value)
    await nextTick()
    renderRadar()
    renderHealthTrend()
  } catch {}
}

async function loadRadar() {
  try {
    const radar = await projectApi.riskRadar(projectId.value)
    await nextTick()
    renderRadarData(radar)
  } catch {}
}

function renderRadar() {
  projectApi.riskRadar(projectId.value).then(radar => {
    renderRadarData(radar)
  }).catch(() => {})
}

function renderRadarData(radar) {
  if (!radarChartRef.value) return
  if (radarChart) { radarChart.dispose(); radarChart = null }
  radarChart = echarts.init(radarChartRef.value)
  const indicator = radar.risks.map(r => ({ name: r.name, max: 100 }))
  const data = radar.risks.map(r => r.score)
  radarChart.setOption({
    tooltip: {},
    radar: { indicator, radius: '65%' },
    series: [{ type: 'radar', data: [{ value: data, name: '风险分', areaStyle: { opacity: 0.3 } }], itemStyle: { color: '#e6a23c' } }],
  })
}

function renderHealthTrend() {
  if (!healthTrendRef.value || !health.value.history?.length) return
  if (healthTrendChart) { healthTrendChart.dispose(); healthTrendChart = null }
  healthTrendChart = echarts.init(healthTrendRef.value)
  healthTrendChart.setOption({
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: health.value.history.map(h => h.created_at?.slice(0,10)) },
    yAxis: { type: 'value', min: 0, max: 100 },
    series: [{ type: 'line', data: health.value.history.map(h => h.health_score), smooth: true, areaStyle: { opacity: 0.15 } }],
  })
}

async function loadMemberLoad() {
  try {
    memberLoad.value = await projectApi.memberLoad(projectId.value)
    await nextTick()
    renderLoadChart()
  } catch {}
}

function renderLoadChart() {
  if (!loadChartRef.value) return
  if (loadChart) { loadChart.dispose(); loadChart = null }
  loadChart = echarts.init(loadChartRef.value)
  loadChart.setOption({
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: memberLoad.value.map(m => m.username), axisLabel: { rotate: 15 } },
    yAxis: { type: 'value' },
    series: [{
      type: 'bar', data: memberLoad.value.map(m => ({
        value: m.load_index,
        itemStyle: { color: m.is_overloaded ? '#f56c6c' : m.load_index >= 10 ? '#e6a23c' : '#67c23a' },
      })),
    }],
  })
}

async function loadClarity() {
  try { taskClarity.value = await projectApi.taskClarity(projectId.value) } catch {}
}

async function loadDebt() {
  try {
    debt.value = await projectApi.collaborationDebt(projectId.value)
    await nextTick()
    renderDebtTrend()
  } catch {}
}

function renderDebtTrend() {
  if (!debtTrendRef.value || !debt.value.history?.length) return
  if (debtTrendChart) { debtTrendChart.dispose(); debtTrendChart = null }
  debtTrendChart = echarts.init(debtTrendRef.value)
  debtTrendChart.setOption({
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: debt.value.history.map(h => h.created_at?.slice(0,10)) },
    yAxis: { type: 'value' },
    series: [{ type: 'line', data: debt.value.history.map(h => h.debt_score), smooth: true, areaStyle: { opacity: 0.15, color: '#e6a23c' } }],
  })
}

async function loadCriticalPath() {
  try { criticalPath.value = await projectApi.criticalPath(projectId.value) } catch {}
}

async function showImpact(task) {
  try {
    impactResult.value = await projectApi.criticalPath(projectId.value, task.id)
    showImpactDialog.value = true
  } catch {}
}

async function refreshSuggestions() {
  suggestionsLoading.value = true
  try { suggestions.value = await projectApi.suggestions(projectId.value) } finally { suggestionsLoading.value = false }
}

async function applySuggestion(s) {
  try {
    await suggestionApi.apply(s.id)
    ElMessage.success('建议已采纳')
    await refreshSuggestions()
  } catch {}
}

async function ignoreSuggestion(s) {
  try {
    await suggestionApi.ignore(s.id)
    ElMessage.success('建议已忽略')
    await refreshSuggestions()
  } catch {}
}

function onSimTypeChange() {
  simForm.value.params = { taskId: null, delayDays: 3, userId: null, days: 3, title: '', assigneeId: null }
  simResult.value = null
}

async function runSim() {
  simLoading.value = true
  try {
    simResult.value = await projectApi.simulate(projectId.value, simForm.value)
  } catch (e) {
    ElMessage.error(e.message || '推演失败')
  } finally { simLoading.value = false }
}

async function loadActiveTasks() {
  try {
    const tasks = await taskApi.list({ projectId: projectId.value })
    activeTasks.value = (tasks || []).filter(t => t.status !== 'DONE' && t.status !== 'CANCELLED')
  } catch {}
}

watch(activeTab, async (tab) => {
  if (tab === 'health') { await loadHealth() }
  else if (tab === 'load') { await loadMemberLoad() }
  else if (tab === 'clarity') { await loadClarity() }
  else if (tab === 'debt') { await loadDebt() }
  else if (tab === 'critical') { await loadCriticalPath() }
  else if (tab === 'suggestions') { await refreshSuggestions() }
  else if (tab === 'simulation') { await loadActiveTasks() }
})

onMounted(async () => {
  loading.value = true
  try {
    await loadProject()
    await loadHealth()
  } finally { loading.value = false }
})

onBeforeUnmount(() => {
  radarChart?.dispose()
  healthTrendChart?.dispose()
  loadChart?.dispose()
  debtTrendChart?.dispose()
})
</script>

<style scoped>
.score-card { text-align: center; }
.score-circle {
  width: 140px; height: 140px; border-radius: 50%; border: 6px solid #67c23a;
  display: flex; flex-direction: column; align-items: center; justify-content: center; margin: 0 auto 16px;
}
.score-value { font-size: 40px; font-weight: 700; }
.score-label { font-size: 13px; color: #909399; }
.score-details { margin-top: 12px; }
.detail-item { margin-bottom: 8px; }
.detail-label { font-size: 13px; color: #606266; display: block; margin-bottom: 4px; }
.stat-card { text-align: center; }
.stat-card .value { font-size: 24px; font-weight: 700; color: #409eff; margin: 8px 0; }
.stat-card .label { color: #909399; font-size: 13px; }
.heatmap { display: grid; grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); gap: 8px; }
.heat-cell { padding: 12px 8px; border-radius: 8px; text-align: center; color: #fff; }
.heat-name { font-size: 13px; margin-bottom: 4px; }
.heat-val { font-size: 20px; font-weight: 700; }
.suggestion-item { border: 1px solid #ebeef5; border-radius: 8px; padding: 14px; margin-bottom: 12px; }
.suggestion-header { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.suggestion-title { font-weight: 500; flex: 1; }
.suggestion-reason { color: #909399; font-size: 13px; margin: 4px 0 8px; }
.suggestion-actions { display: flex; gap: 8px; }
</style>
