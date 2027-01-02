export * from './types.js';
export * from './settings.js';
export * from './learning/index.js';
export * from './recettes/recettes.js';
export {
  applyMachineProfile,
  assertChatModelDownload,
  chatOllamaOptions,
  chatProviderConfig,
  resolveChatModel,
  modelIsInstalled,
  modestChatModel,
  offeredCodeModels,
  planStartup,
  selectMachineProfile,
  shouldDownloadChatModel,
  videoAnalysisEnabled,
  type MachineMeasure,
  type MachineProfileId,
  type ProfileDecision,
} from './machine/profile.js';
export * from './personalization/index.js';
export * from './knowledge/index.js';

export * from './providers/types.js';
export { MockProvider, mockDescriptor } from './providers/mock.js';
export { OpenAIProvider, openAIDescriptor } from './providers/openai.js';
export { AnthropicProvider, anthropicDescriptor } from './providers/anthropic.js';
export { ProviderRegistry, createDefaultRegistry } from './providers/registry.js';

export * from './modeles/index.js';
export * from './strata/traducteur.js';
export {
  OllamaProvider,
  setOllamaRoute,
  ollamaDescriptor,
  OLLAMA_DEFAULT_MODEL,
  OLLAMA_RECOMMENDED_MODEL,
  OLLAMA_FALLBACK_MODEL,
  OLLAMA_RECOMMENDED_NUM_CTX,
  detectLeakedToolCallAttempt,
  type LeakedToolCallAttempt,
} from './providers/ollama.js';
export {
  checkOllamaStatus,
  normalizeBaseUrl as normalizeOllamaBaseUrl,
  type OllamaServerStatus,
  type OllamaModelInfo,
  type OllamaStatusResult,
  type FetchLike as OllamaFetchLike,
} from './providers/ollamaStatus.js';
export {
  OLLAMA_RTX2060_6GB_RECOMMENDATIONS,
  OLLAMA_TOOL_CATALOG_FOOTPRINT,
  getOllamaDefaultRecommendation,
  type OllamaModelRecommendation,
  type OllamaRecommendationRole,
} from './modeles/ollamaModels.js';
export {
  testOllamaConnection,
  type OllamaDiagnosticResult,
  type OllamaDiagnosticStep,
  type OllamaDiagnosticStepId,
  type TestOllamaConnectionOptions,
} from './providers/ollamaDiagnostics.js';

export * from './tools/types.js';
export { ToolManager, defineTool, teamOnlyTools } from './tools/manager.js';
export type { ToolExecutionEvents } from './tools/manager.js';
export { mayRepeat, REPEAT_WAIT_MS, TeamToolView } from './tools/teamView.js';
export type { FacadeResolution, TeamToolViewOptions, ToolFacade } from './tools/teamView.js';
export * from './files/fileRules.js';
export {
  TOOL_OUTCOME_KINDS,
  classifyThrownError,
  isUnverifiedContent,
  outcomeFromResult,
  presentUserContent,
  toolFailure,
  toolSuccess,
  toolUnverified,
  type ClassifiedToolFailure,
} from './tools/outcome.js';
export { redactSecrets, redactValue } from './security/redact.js';
export { debugLog } from './security/debugLog.js';
export {
  defaultCategoryPolicies,
  categoryLabels,
  policyLabels,
  CONFIGURABLE_CATEGORIES,
  requiresConfirmation,
  parseCategoryPolicies,
} from './tools/permissions.js';

export * from './audit/types.js';
export { buildAuditEntry, InMemoryAuditLogStore } from './audit/log.js';

export {
  Agent,
  CURRENT_INFO_TOOL_NAME,
  DEFAULT_SYSTEM_PROMPT,
  HARD_TOOL_ROUND_CAP,
  composeSystemPrompt,
  isSpotifyToolName,
  looksLikeWebResearchIntent,
  temperatureForTurn,
  type AgentEvent,
  type AgentOptions,
} from './agent/agent.js';
export {
  VOICE_TRANSCRIPTION_NOTICE,
  withVoiceOriginNotice,
  type MessageOrigin,
} from './agent/voiceOriginNotice.js';
export * from './agent/orchestra.js';
export * from './agent/modelIdle.js';
export * from './agent/expressRules.js';
export * from './agent/compareIntent.js';
export * from './agent/clarify.js';
export * from './agent/suites.js';
export * from './agent/reprise.js';
export * from './agent/enCours.js';
export * from './agent/talk.js';
export * from './agent/plan.js';
export * from './agent/teamFacades.js';
export * from './agent/claimGuard.js';
export { DATA_RETRY_NOTE, unseenReply } from './agent/unseenData.js';
export * from './agent/overwriteGuard.js';
export * from './agent/safetyNet.js';
export * from './agent/writtenCode.js';
export * from './agent/textQuestion.js';
export * from './agent/directOrders.js';
export * from './agent/fileOrders.js';
export * from './agent/earlierTalk.js';
export * from './agent/souvenir.js';
export * from './agent/teamTurn.js';
export * from './agent/discussionWork.js';
export * from './agent/privateTurns.js';
export * from './agent/pcIntents.js';
export * from './agent/webIntents.js';
export * from './search/providers/openMeteoReport.js';
export * from './agent/familyChanges.js';
export * from './agent/waitingNews.js';
export * from './agent/gpuSplit.js';
export {
  teamValidationEnabled,
  validationPathForHow,
  type ValidationPath,
} from './trieur/validationSettings.js';
export {
  pickLatestRouterScore,
  routerScoreFromBench,
  type MeasuredBench,
  type RouterScoreLine,
} from './trieur/score.js';
export * from './agent/persona.js';

export * from './search/types.js';
export { WikipediaSearchProvider, wikipediaDescriptor } from './search/providers/wikipedia.js';
export { GoogleSearchProvider, googleDescriptor } from './search/providers/google.js';
export { BraveSearchProvider, braveDescriptor } from './search/providers/brave.js';
export {
  SearchProviderRegistry,
  createDefaultSearchRegistry,
  createWebSearchRegistry,
} from './search/registry.js';
export {
  DuckDuckGoSearchProvider,
  duckDuckGoDescriptor,
  isDuckDuckGoChallenge,
  parseDuckDuckGoHtml,
  parseDuckDuckGoLite,
  unwrapDuckDuckGoHref,
} from './search/providers/duckduckgo.js';
export { BingSearchProvider, bingDescriptor, parseBingHtml, unwrapBingHref } from './search/providers/bing.js';
export {
  BingNewsRssProvider,
  GoogleNewsRssProvider,
  bingNewsDescriptor,
  googleNewsDescriptor,
  parseRssItems,
  unwrapBingNewsLink,
} from './search/providers/newsRss.js';
export { TavilySearchProvider, tavilyDescriptor } from './search/providers/tavily.js';
export {
  OPEN_METEO_LABEL,
  describeWeatherCode,
  fetchOpenMeteoWeather,
  fetchOpenMeteoWeatherAt,
  localTimeToIso,
  searchOpenMeteoPlaces,
  type GeocodingPlace,
  type WeatherDayFocus,
} from './search/providers/openMeteo.js';
export {
  KEYLESS_NEWS_ORDER,
  KEYLESS_WEB_ORDER,
  dedupeResults,
  chosenEngineRefusal,
  missingKeyNotice,
  redactKey,
  describeAttempts,
  newsProviderOrder,
  searchAllMerged,
  searchWithFallback,
  webProviderOrder,
  type ChainSearchOptions,
  type ChainedSearchResponse,
  type SearchAttempt,
} from './search/chain.js';
export {
  formatCurrentSearchForModel,
  searchCurrentInfo,
  sourceLabel,
  type CurrentSearchDeps,
  type CurrentSearchRequest,
  type CurrentSearchResult,
  type CurrentSource,
} from './search/currentSearch.js';
export {
  ageInDays,
  formatCurrentDateTime,
  formatSourceDate,
  leadingSnippetDate,
  localTimeZone,
  parseFeedDate,
} from './search/dates.js';
export { filterRelevant, relevanceScore, significantTokens } from './search/relevance.js';
export {
  NEWS_HEADLINES_QUERY,
  detectCurrentInfoIntent,
  extractCity,
  isCurrentInfoQuestion,
  type CurrentInfoKind,
  type CurrentInfoPlan,
} from './agent/currentInfo.js';
export {
  CURRENT_INFO_TURN_PROMPT,
  citedSources,
  currentDatePrompt,
  currentInfoFailureReply,
  formatSourcesFooter,
  stripSourcesFooter,
} from './agent/citations.js';
export {
  isSafeHttpUrl,
  mediaLabelFromFooterSegment,
  splitSourcesFooterForDisplay,
  type SourceDisplayLink,
} from './agent/sourcesDisplay.js';
export {
  LOCATION_ASK_REPLY,
  isLocalPlaceQuestion,
  needsNamedPlace,
  planCurrentInfoTurn,
  weatherFocusFromQuestion,
  type CurrentInfoTurnPlan,
} from './agent/homePlace.js';

export * from './media/types.js';
export * from './media/library.js';
export * from './agent/nameMatch.js';
export {
  extractSpotifyPlayQuery,
  isCommandLineRequest,
  isMusicIntent,
  isSpotifyNextPhrase,
  isSpotifyPausePhrase,
  isSpotifyPreviousPhrase,
  isSpotifyResumePhrase,
  mentionsMusic,
  musicChoiceIsDoubtful,
  musicDoubtQuery,
  readSpotifyPlay,
  searchQueryVariants,
  type SpotifyPlayRead,
} from './media/playIntent.js';
export {
  extractSpotifyPlayDeviceHint,
  extractSpotifyPlayDeviceHintFromQuery,
  extractSpotifyTransferTarget,
  isSpotifyTransferPhrase,
  clearSpotifyPlayDeviceHint,
  peekSpotifyPlayDeviceHint,
  stashSpotifyPlayDeviceHint,
  takeSpotifyPlayDeviceHint,
  stripSpotifyPlayDeviceSuffix,
  SPOTIFY_DEVICE_ASK_MS,
  SPOTIFY_DEVICE_FALLBACK_REPLY,
  rememberSpotifyDeviceAsk,
  peekSpotifyDeviceAsk,
  noteSpotifyDeviceAskRetried,
  clearSpotifyDeviceAsk,
  clearSpotifyDeviceAsks,
  suppressNextSpotifyDeviceAsk,
  consumeSpotifyDeviceAskSuppressed,
  clearSpotifyDeviceAskSuppression,
  isSpotifyHaltPhrase,
  interpretSpotifyDeviceAnswer,
  spotifyDeviceQuestion,
  isSpotifyDeviceQuestion,
  connectSpeakerNamesForAsk,
  type SpotifyPlayDeviceHint,
  type SpotifyTransferTarget,
  type SpotifyDeviceAsk,
  type SpotifyDeviceAnswer,
} from './media/spotifyDeviceVoice.js';

export {
  DEFAULT_SITEBLOCK_BASE_URL,
  SITEBLOCK_TIME_PATTERN,
  checkSiteBlockBaseUrl,
  type SiteBlockUrlCheck,
} from './siteblock/url.js';
export {
  extractSiteBlockIntent,
  normalizeSiteBlockDomain,
  siteAddressQuestion,
  type SiteBlockToolPlan,
} from './siteblock/intent.js';
export { SITEBLOCK_SYSTEM_PROMPT_FRAGMENT, withSiteBlockPrompt } from './siteblock/prompt.js';

export * from './market/types.js';
export { chooseListing, listedInParis, type ListingCandidate, type ListingChoice } from './market/chooseListing.js';
export { detectStockRequest, type StockRequest } from './market/stockIntent.js';
export {
  formatStockSpoken,
  readStockOutcomes,
  speakStockOutcomes,
  spokenParisTime,
  stockNotFoundReply,
  type StockOutcomeRow,
} from './market/stockReply.js';
export {
  YahooFinanceMarketDataProvider,
  yahooFinanceDescriptor,
} from './market/providers/yahooFinance.js';
export { FinnhubMarketDataProvider, finnhubDescriptor } from './market/providers/finnhub.js';
export { MarketDataProviderRegistry, createDefaultMarketDataRegistry } from './market/registry.js';

export { extractYoutubeUrl, parseYoutubeVideoId, youtubeUrlProblem, INVALID_YOUTUBE_URL_MESSAGE } from './youtube/url.js';
export {
  NO_CAPTIONS_ERROR,
  captionTracksFromPlayer,
  fetchYoutubeTranscript,
  loadYoutubePlayer,
  orderCaptionTracks,
  parseCaptionPayload,
  pickCaptionTrack,
  readBestCaption,
  titleFromPlayer,
} from './youtube/captions.js';
export { listAudioOnlyFormats, pickAudioOnlyFormat } from './youtube/audioFormat.js';
export { splitTranscript } from './youtube/chunk.js';
export { IMPORTANCE_RUBRIC, chunkPrompt, mergePrompt } from './youtube/rubric.js';
export { detectVideoDomain, FINANCE_DISCLAIMER, type VideoDomain } from './youtube/domain.js';
export { formatMediaTimestamp, joinTimedParts, type TimedTranscriptPart } from './youtube/timed.js';
export { dropSentencesWithInventedNumbers, numbersIn } from './youtube/numbers.js';
export { condenseTranscript, type TextComplete } from './youtube/summarize.js';
export {
  CAPTION_FALLBACK_NOTICE,
  summarizeYoutubeVideo,
  type YoutubeSummaryDeps,
} from './youtube/listen.js';
export { resolveLocalSummaryModel } from './youtube/localModel.js';
export {
  buildVideoMemory,
  classifyClaim,
  formatVideoAnalysis,
  formatVideoMemory,
  importanceBand,
  scoreSegment,
  scoreTranscript,
  visionHook,
  type Claim,
  type ClaimKind,
  type ScoredSegment,
  type VideoMemoryRecord,
  type VisionHook,
} from './youtube/analysis.js';

export { extractReadableText, type ReadablePage } from './web/readableText.js';
export { checkUrlSafety, isPrivateIpAddress, type UrlSafetyResult } from './web/urlSafety.js';
export {
  RETRYABLE_HTTP_STATUSES,
  fetchPublicText,
  frenchHttpMessage,
  httpOutcome,
  isRetryableHttpStatus,
  retryAfterMs,
  type FetchTextResult,
} from './web/resilientFetch.js';
export {
  assessHtml,
  compareSources,
  dedupeHits,
  formatClaimLabels,
  normalizeResearchUrl,
  researchDomain,
  selectSources,
  type ReadSource,
  type ResearchBrief,
  type ResearchHit,
} from './web/research.js';

export { classifyUpdateError } from './update/errorClassifier.js';
export {
  compareSemver,
  githubLatestYmlUrl,
  interpretLatestYmlResponse,
  parseLatestYmlVersion,
  GITHUB_UPDATES_OWNER,
  GITHUB_UPDATES_REPO,
  type UpdateFeedInterpretation,
  type UpdateFeedKind,
} from './update/feed.js';
export type { UpdateFailure, UpdateFailureKind } from './update/types.js';

export {
  InMemoryConversationStore,
  newConversation,
  summarize,
  withMessages,
  withoutPast,
  type ConversationStore,
} from './history/store.js';
export * from './history/merge.js';
export * from './history/shared.js';
export * from './agent/lookingPhrase.js';
export * from './history/budget.js';
export * from './history/recap.js';

export * from './speech/types.js';
export { SpeechToTextRegistry, TextToSpeechRegistry } from './speech/registry.js';
export { createDefaultSttRegistry, createDefaultTtsRegistry } from './speech/default-registries.js';
export { OpenAISttProvider, openAISttDescriptor } from './speech/openai-stt.js';
export { OpenAITtsProvider, openAITtsDescriptor, OPENAI_TTS_VOICES } from './speech/openai-tts.js';
export {
  PIPER_TTS_ID,
  PIPER_SAMPLE_RATE,
  PIPER_PREVIEW_TEXT,
  PIPER_VOICES,
  DEFAULT_PIPER_VOICE_ID,
  describePiperVoice,
  splitFrenchSentences,
  shouldStreamPiperSpeech,
  concatWavClips,
  PIPER_STREAM_CHAR_THRESHOLD,
  PIPER_STREAM_LATENCY_MS,
  PIPER_BENCHMARK_SAMPLE_CHARS,
  type PiperVoiceDefinition,
} from './speech/piper.js';
export { localPiperTtsDescriptor, listPiperVoiceDescriptors } from './speech/piperTts.js';
export {
  PIPER_RELEASE,
  PIPER_LINUX_X64_URL,
  PIPER_WINDOWS_X64_URL,
  PIPER_LINUX_X64_ARCHIVE_SHA256,
  PIPER_WINDOWS_X64_ARCHIVE_SHA256,
  PIPER_MODEL_ASSETS,
  requiredPiperAssetChecks,
  resolvePiperBinaryTarget,
  PIPER_WINDOWS_BUNDLE_CHECKS,
  type PiperModelAsset,
  type PiperBinaryTarget,
} from './speech/piperAssets.js';
export { normalizePiperStdinText } from './speech/piperInput.js';
export { playPiperPartsWithPrefetch } from './speech/piperStream.js';
export { PIPER_VOICE_CREDITS, PIPER_ENGINE_CREDITS, type PiperVoiceCreditLine } from './speech/piperCredits.js';
export { concatFloat32, encodeWav, decodeWav, type DecodedWav } from './speech/wav.js';
export {
  isWhisperHallucination,
  normalizeForWakeWordMatch,
  levenshteinDistance,
  defaultWakeWordVariants,
  matchesWakeWord,
  stripLeadingWakeWord,
  commandAfterWakeWord,
  type WakeWordTextMatchConfig,
} from './speech/wakeWordTextMatch.js';
export {
  evaluateWakeWordWindow,
  peakEnergy,
  speechDurationMs,
  defaultWakeWordTranscriptionGateOptions,
  type TranscribeWindow,
  type WakeWordTranscriptionGateOptions,
  type WakeWordTranscriptionResult,
} from './speech/wakeWordFromTranscript.js';
export { WHISPER_WAKE_WORD_LANGUAGE, WHISPER_DICTATION_LANGUAGE } from './speech/whisperModels.js';
export { refineFrenchDictation } from './speech/dictationPhoneticFix.js';
export { collapseRepeatedSentences } from './speech/transcriptCleanup.js';
export { highpassDictationPcm, preprocessDictationPcm } from './speech/dictationAudio.js';
export {
  VOICE_ASSETS_PROTOCOL,
  VOICE_ASSET_HOSTS,
  ORT_WASM_MJS,
  ORT_WASM_BINARY,
  WHISPER_MODEL_REPO,
  WHISPER_LOCAL_MODEL_ROOT,
  OPENWAKEWORD_MODEL_FILES,
  REQUIRED_VOICE_ASSETS,
  VOSK_MODEL_ARCHIVE,
  VOSK_MODEL_NAME,
  parseVoiceAssetUrl,
  voiceAssetContentType,
  voiceAssetUrl,
  type OpenWakeWordModelFile,
  type VoiceAssetHost,
  type VoiceAssetKind,
  type VoiceAssetSpec,
} from './speech/voiceAssets.js';
export {
  VOSK_JARVIS_DECOYS,
  voskGrammar,
  voskMinConfidence,
  voskWakeHits,
  voskWakeWindow,
  type VoskWord,
} from './speech/voskWakeWord.js';
export {
  wrapWakeWordEngineWithTranscriptConfirmation,
  confirmWakeWordCandidate,
  type ConfirmWakeWordCandidateResult,
  type TranscriptConfirmationOptions,
} from './speech/confirmWakeWordCandidate.js';
export {
  wrapWakeWordEngineWithLoadFallback,
  type WakeWordLoadFallbackOptions,
} from './speech/wakeWordLoadFallback.js';
export {
  OPENWAKEWORD_FRAME_SIZE,
  OPENWAKEWORD_SAMPLE_RATE,
  OPENWAKEWORD_INT16_SCALE,
  OPENWAKEWORD_MEL_BINS,
  OPENWAKEWORD_MEL_CONTEXT,
  OPENWAKEWORD_MEL_WINDOW,
  OpenWakeWordMelStream,
  openWakeWordSensitivityToThreshold,
  describeOpenWakeWordLoadError,
  resampleLinear,
  scaleOpenWakeWordPcm,
  takeFixedFrames,
} from './speech/openWakeWord.js';
export {
  CAPTURE_DEVICE_LOST_ERROR,
  CAPTURE_NO_AUDIO_ERROR,
  CAPTURE_TIMEOUT_ERROR,
  CAPTURE_UNSUPPORTED_ERROR,
  COMMUNICATIONS_INPUT_ID,
  DEFAULT_INPUT_ID,
  actionOnDeviceChange,
  captureConstraints,
  captureFailureCause,
  captureFailureText,
  describeCaptureFailure,
  formatCaptureTimings,
  formatSeconds,
  isSystemDefaultInput,
  recoveryDelayMs,
  redactDeviceId,
  resolveCaptureTarget,
  shouldFallbackToDefault,
  withoutDefaultPrefix,
  type CaptureFailure,
  type CaptureStep,
  type CaptureTarget,
  type CaptureTimings,
  type DeviceChangeAction,
  type MediaTrackConstraintsLike,
} from './speech/microphoneCapture.js';
export {
  ATTENUATED_PEAK,
  DICTATION_MAX_GAIN,
  DICTATION_MIN_PEAK_TO_BOOST,
  DICTATION_TARGET_PEAK,
  FULL_SCALE_PEAK,
  attenuateClipping,
  normalizeDictationLevel,
  type AttenuatedPcm,
} from './speech/voiceGain.js';
export {
  LoopbackInputError,
  chooseMicrophone,
  isLoopbackOrMixInput,
  loopbackInputMessage,
  microphoneOptionLabel,
  windowsDefaultInput,
  type AudioInputOption,
  type MicrophoneChoice,
} from './speech/audioInput.js';
export {
  CircularPcmBuffer,
  WakeTriggerGate,
  slidingWindows,
} from './speech/wakeBuffer.js';
export {
  WakeWordDetector,
  SpeechBurstDetector,
  averageProfiles,
  buildWakeWordProfile,
  buildWakeWordProfileFromPcm,
  buildWakeWordProfilesFromPcm,
  buildWakeWordProfileFromEnergyFrames,
  energyFramesFromPcm,
  extractSpeechBurstRanges,
  paddedEnergyWindow,
  zeroCrossingRate,
  computeRms,
  defaultWakeWordOptions,
  sensitivityToThreshold,
  thresholdToSensitivity,
  SENSITIVITY_THRESHOLD_RANGE,
  WAKE_WORD_PROFILE_LENGTH,
  WAKE_WORD_BURST_DURATION_MS,
  WAKE_WORD_SPEECH_ZCR,
  type WakeWordProfile,
  type WakeWordProfileFromPcmResult,
  type WakeWordProfilesFromPcmResult,
  type WakeWordClipRejectReason,
  type SpeechBurstRange,
  type WakeWordDetectorConfig,
  type WakeWordDetectorOptions,
  type WakeWordMatchStrategy,
} from './speech/wakeword.js';
export {
  LocalTemplateWakeWordEngine,
  createLocalTemplateWakeWordEngine,
  splitWakeWordWindow,
  type WakeWordWindow,
  type WakeWordEngine,
  type WakeWordEngineConfig,
  type WakeWordEngineController,
  type WakeWordEngineHandlers,
} from './speech/wakewordEngine.js';
export * from './speech/wakeLearning/index.js';
export * from './speech/endOfSpeech.js';
export {
  ADDRESSEE_SYSTEM_PROMPT,
  DEFAULT_FOLLOW_UP_SECONDS,
  addresseeCheckEnabled,
  leadingOrder,
  addresseeUserPrompt,
  followUpAddressee,
  followUpWindowMs,
  parseAddresseeReply,
  stripTrailingWakeWord,
  wakeWordAddress,
  wakeWordHeard,
  type AddresseeVerdict,
  type WakeAddress,
} from './speech/addressee.js';
export {
  CALL_SILENCE_MS,
  ConversationSession,
  FOLLOW_UP_WINDOW_MS,
  type ConversationSessionOptions,
  LISTEN_MAX_MS,
  WAKE_GRACE_MS,
  classifySpokenTurn,
  isConversationStop,
  type ConversationPhase,
  type SpokenTurnDecision,
} from './speech/conversationSession.js';
export * from './google/index.js';
export * from './phone/phone.js';
export * from './phone/phoneSettings.js';
export * from './phone/push.js';
export * from './phone/partage.js';
export * from './phone/siri.js';
export * from './speaker/speaker.js';
export * from './speaker/manifest.js';
export * from './speaker/provisioning.js';
export * from './speaker/ports.js';
export * from './speaker/setupFlow.js';
export * from './speaker/interfaces.js';
export * from './speaker/diag.js';
export * from './speaker/signal.js';
export * from './speaker/shortSpeech.js';
export * from './speaker/pcScreen.js';
export * from './speaker/chrono.js';
export * from './speaker/bargeIn.js';
export * from './speaker/reflex.js';
export * from './speaker/warmup.js';
export * from './speaker/screen.js';
export * from './speaker/voiceControl.js';
export { foldRequest } from './agent/teamIntents.js';
export { encodeQr, qrSvgPath, QR_MAX_VERSION, type QrMatrix } from './qr/qrCode.js';
export * from './rover/index.js';
export * from './images/index.js';
export * from './yeux/index.js';
export * from './developer/index.js';
export * from './onboarding/index.js';
export * from './settingsMap/index.js';
export * from './health/index.js';
export * from './backup/index.js';
export * from './vault/index.js';
export * from './privacy/index.js';
export * from './vitesse/options.js';
export * from './vitesse/contexteTete.js';
export * from './atelier/index.js';
export * from './holo/index.js';
// Bases du quotidien : listes de choses à faire, rappels, minuteurs, réveils, carnet de notes.
export * from './pensebete/index.js';
export * from './cao/index.js';
export * from './styleDylan/index.js';
export * from './quotidien/moonraker.js';
// L'imprimante 3D pour les équipes du chef d'orchestre (outils manquants, lot 4).
export * from './imprimante/index.js';
// Les lumières du bureau, et les appareils de la maison qui ne sont pas reliés (lot 4).
export * from './maison/index.js';
export { applianceReply, type ApplianceReply } from './agent/appareils.js';
// Prendre les devants : les nouvelles, le point du retour, maison ou dehors (lot 6).
export * from './bourse/index.js';
// Carte 09d / 09e — la boîte à idées.
export * from './idees/index.js';
export * from './savoir/index.js';
export * from './initiative/index.js';
// Le topo de l'équipe, envoyé sur le téléphone (carte 11c).
export * from './topo/index.js';
// Piloter l'équipe en parlant à Jarvis (carte 11a).
export * from './equipe/index.js';
// « Où j'en étais ? » sur un projet, ou sur tous (carte 15a).
export * from './projets/index.js';
// Un jeu tourne : il passe avant tout (carte 09f).
export * from './jeu/jeu.js';
// VX, le logiciel de montage : où il en est, et ce qu'on lui demande.
export * from './vx/index.js';
// Redessiner le logo flou d'un client : le moteur seul (carte 15d).
export * from './logo/index.js';

// L'aperçu d'un bandeau sur la photo d'une voiture (carte 15e).
export { bordDuBandeau, coinsImpossibles, masquerZone, poserBandeau, rangerCoins, repererDevant, tailleDe as tailleDuBandeau } from './bandeau/index.js';
export type { BandeauPose, Coins, Devant, ImageRgba as PhotoRgba, Point as PointPhoto, Peint, ReglagesBandeau, Zone as ZonePhoto } from './bandeau/index.js';

// La prise universelle : brancher un logiciel qui parle MCP (carte 15g).
export * from './prises/index.js';
// Les commandes notées à la voix (carte 15b).
export * from './commandes/index.js';
// Les tickets et factures en photo (carte 15f).
export * from './depenses/index.js';
// Les ratés de Jarvis, repérés, réunis et comptés (carte 11b).
export * from './rates/index.js';
