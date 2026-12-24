# 대범한사람들(VIGTIGER) 홈페이지

Next.js(App Router) 기반 회사 홈페이지입니다. GitHub에 푸시하면 Vercel이 자동으로 배포합니다.

## 페이지

한국어는 접두사 없이, 영어는 `/en` 을 붙입니다. (예: `/services/to` ↔ `/en/services/to`)

| 주소 | 내용 |
| --- | --- |
| `/` | 홈 |
| `/about` | 회사소개 |
| `/services/advirtual` | 애드버추얼 |
| `/services/shopping` | 쇼핑올인원 |
| `/services/to` | 티오(TO) |
| `/apply/creator` | 크리에이터 비즈니스 상담 신청 |
| `/apply/advertiser` | 광고주 광고 신청 |
| `/apply/partner` | 상품 파트너 입점 신청 |
| `/privacy` | 개인정보처리방침 |
| `/insights` | 인사이트 첫 화면 — 업계 동향·Hot Contents 최신 글 (한국어 전용) |
| `/insights/trends`, `/insights/trends/YYYY-MM-DD` | 업계 동향 — 데일리 인플루언서 마케팅 기사 정리 |
| `/insights/hot`, `/insights/hot/YYYY-MM-DD` | Hot Contents — 전날 화제가 된 소셜 콘텐츠 추천 |
| `POST /api/apply` | 신청서 접수 → Supabase 저장 |

신청서 주소에 `?interest=to` 처럼 붙이면 관심 서비스가 미리 체크됩니다 (`advirtual`, `shopping`, `to`).
기존 vigtiger.com(Notion) 페이지 주소는 `next.config.ts` 에서 새 페이지로 영구 리디렉션됩니다.

## 자주 고치는 곳

- **홈·공통 문구(한/영)**: `lib/dictionary.ts`
- **서브 페이지 문구(한/영)**: `lib/pages.ts`
- **신청서 항목·선택지**: `lib/forms.ts` (화면과 서버 검증이 같은 정의를 씁니다)
- **색·글꼴·레이아웃**: `app/globals.css` (포인트 색은 `--accent`, 기본 글꼴은 Apple SD Gothic Neo, 대체 글꼴 Noto Sans KR)

## 도메인 역할

| 도메인 | 역할 | 코드 |
| --- | --- | --- |
| www.vigtiger.com | 대범한사람들 홈페이지 | `app/[lang]` |
| partners.vigtiger.com | 브랜드 비즈니스 파트너 (티오 제품 등록·수정 요청) | `app/partners` |
| admin.vigtiger.com | 대범한사람들 업무 관리 시스템 | `app/admin` |
| to.vigtiger.com | 크리에이터용 티오(TO) — 서비스 소개 · 제품 리스트 · 상담신청 · 회사소개 | `app/tosite` |

한 프로젝트를 `proxy.ts`가 도메인별로 나눠 보여 줍니다 (주소창은 그대로, 내부 경로만 `/admin/…`, `/partners/…`). 예전 주소 `vigtiger.com/admin/…`, `vigtiger.com/partners/…`, `vigtiger.com/tosite/…` 는 각 전용 도메인으로 이동합니다. 로컬에서는 `admin.localhost:3000`, `partners.localhost:3000`, `to.localhost:3000` 으로 확인합니다.

## 업무 관리 시스템 (admin.vigtiger.com)

로그인: 직원 계정(이메일·비밀번호, 대표 관리자가 [설정 › 직원 계정]에서 발급) 또는 **대표 관리자 비밀번호**(`ADMIN_PASSWORD`). 검색엔진에는 노출되지 않습니다.

- 유형별 탭(크리에이터·광고주·상품 파트너·TO 신청)과 건수, 상태 필터, 이름·회사·이메일·연락처·관심 제품 검색
- 목록에서 바로 처리 상태 변경: 신규 → 검토 중 → 연락함 → 진행 확정 / 보류·종료
- 상세 화면: 신청 내용 전체(선택지는 한글 라벨로 표시), 내부 메모 저장, 신청 삭제(2단계 확인 후 영구 삭제 — 테스트·중복·스팸 정리용)
- 엑셀(CSV) 내려받기: 현재 보고 있는 탭·필터 그대로. 유형 탭에서 받으면 항목별로 칸이 나뉩니다.

### 관리자 메뉴 구조

왼쪽 사이드바(휴대폰에서는 위쪽 가로 메뉴), 로그인하면 **홈**부터 열립니다. 메뉴 옆 숫자는 처리할 일(신규 신청·정산 대기·검토 대기 초안)입니다.

| 그룹 | 메뉴 | 화면 (admin.vigtiger.com) |
| --- | --- | --- |
| 홈 | 홈 | `/` 전체 업무 현황 |
| 비즈니스 | 제휴 신청 | 현황 `/dashboard/applications` · 목록 `/applications` |
| 비즈니스 | 공동구매 | 현황 `/dashboard/groupbuys` · 목록 `/groupbuys` |
| 티오 파트너스 | 현황 · 승인 대기 · 제품 · 브랜드·계정 · 제품 리스트 · 추천·핫딜 | `/to` · `/to/review` · `/to/products` · `/to/brands` · `/to/catalog` · `/to/promo` |
| 콘텐츠 | 업계 동향 · 핫 콘텐츠 | `/insights?kind=trends` · `/insights?kind=hot` |
| 설정 | 직원 계정 · 작업 기록 | `/settings/accounts` · `/settings/log` |

모든 화면 머리는 '그룹 → 제목(+도구) → 설명 → 탭(현황 · 목록)' 순서입니다. 메뉴 정의는 `lib/admin/nav.ts`.

### 대시보드

- **통합** `/`: 오늘 확인할 일(신규 신청·정산 대기·오늘 인사이트 상태), 이번 달 vs 지난달 핵심 숫자, 월별 신청 수·공동구매 매출, 최근 신청·공동구매.
- **신청 접수** `/dashboard/applications`: 기간(최근 30일·90일·올해·전체)별 유형·처리 단계·확정률, 월별 추이(유형 누적), 크리에이터 관심 서비스·구독자·카테고리·관심 제품, 광고주 예산·제품 카테고리.
- **공동구매** `/dashboard/groupbuys`: 기간별 매출·회사 수익·건당 평균·전환율·정산 대기, 월별 매출·수익, 브랜드·크리에이터·플랫폼·제품 순위, 재진행 판단·진행 상태·정산 비율. 시작일 기준, 취소 건 제외.
- 모든 차트는 서버에서 그리는 가벼운 SVG/HTML(애니메이션 없음)이고, 막대에 마우스를 올리면 값이, '표로 보기'를 누르면 숫자 표가 나옵니다.

### 공동구매 결과 (`/groupbuys`)

- 공동구매 한 건마다 기본 정보(브랜드·제품·크리에이터·플랫폼·기간·상태), 판매 실적(정가·공구가·판매 수량·총 매출), 수익 정산(크리에이터 수수료율·정산액·회사 수익·정산 완료·정산일), 콘텐츠 성과(링크·조회수·클릭 수), 재진행 판단(추천/보류/안 함·이유), 메모를 기록합니다.
- 총 매출을 비우면 공구가 × 판매 수량, 크리에이터 정산액을 비우면 총 매출 × 수수료율로 저장합니다. 할인율·전환율(판매÷클릭)은 화면에서 계산해 보여 줍니다.
- 목록 위에 건수·총 매출·판매 수량·정산액·회사 수익·정산 대기 합계(취소 제외), 아래에 브랜드·크리에이터별 매출 TOP 5가 나옵니다. 상태·연도·검색·정산 대기 필터, CSV 내려받기 지원.
- **엑셀 업로드**: `/groupbuys/import` 에서 .xlsx 또는 CSV를 올리면 머리글을 자동 인식(예: 매출액→총 매출, 수수료율→크리에이터 수수료율)하고 줄별 오류를 미리 보여 줍니다. 한 줄이라도 오류가 있으면 저장하지 않습니다. 양식은 `/groupbuys/template`.
- 데이터는 Supabase `groupbuys` 테이블에 있고, 공개 키로는 읽을 수 없습니다(서버의 secret 키로만 접근).

새 신청이 저장되면 `SLACK_WEBHOOK_URL` 로 지정한 슬랙 채널에 알림이 가고, 알림의 버튼으로 해당 신청의 관리자 화면을 바로 열 수 있습니다. 알림이 실패해도 접수는 정상 저장됩니다.

데이터는 Supabase 프로젝트 `vigtiger-site` 의 `applications` 테이블에 있습니다.
테이블은 RLS로 "등록만" 허용되어 있어 공개 키로는 읽을 수 없고, 관리자 페이지는 서버에서 비밀 키로만 조회합니다.

## 인사이트 (업계 동향 · Hot Contents)

- 평일 아침 예약 작업 두 개가 초안을 Supabase `insight_posts` 테이블에 넣습니다 (`status = draft`). `kind` 가 `trends`(업계 동향: 기사 정리) 또는 `hot`(Hot Contents: 전날 화제 콘텐츠)이고, 같은 날짜에 종류별로 1건씩입니다.
- Hot Contents 항목에는 플랫폼·채널·확인된 반응 수치·왜 떴나·활용 포인트·관련 기사 링크가 들어갑니다. 원본 게시물은 링크로만 연결하고 썸네일·영상은 옮기지 않습니다.
- 관리자 페이지 `/insights` 에서 제목·도입·기사 요약·'대범한사람들의 시선'을 고치고, 기사를 빼거나 순서를 바꾼 뒤 **저장하고 게시**를 누르면 `/insights` 에 올라갑니다. 게시 취소·삭제도 같은 화면에서 합니다.
- 평일 오전 9시 30분에 예약 작업이 그날 아직 게시되지 않은 초안을 자동 게시합니다. 그 전에 관리자 페이지에서 고치거나 게시 취소·삭제할 수 있습니다.
- 한국어 홈의 **Today's Issue** 섹션은 업계 동향·Hot Contents의 가장 최근 게시 글을 보여 줍니다(5분 캐시, 관리자 게시 시 즉시 갱신).
- 공개 키로는 게시된 글만 읽을 수 있습니다(RLS). 홈페이지는 5분마다, 게시 버튼을 누르면 즉시 새로 고칩니다.
- 요약은 원문을 옮기지 않고 2~3문장으로 새로 쓰고, 원문 링크와 언론사를 꼭 남깁니다.

## TO 파트너스 (partners.vigtiger.com — 티오 제품 관리)

브랜드 담당자 전용 사이트입니다. 승인·브랜드·계정 관리는 admin.vigtiger.com [티오 파트너스] 메뉴에서 합니다. 관리자 계정은 파트너 사이트에, 브랜드 계정은 관리 사이트에 로그인할 수 없습니다.

- **브랜드 담당자 계정**: 관리자가 브랜드 화면에서 발급 → 임시 비밀번호(한 번만 표시) → 첫 로그인 때 새 비밀번호로 변경. 5번 틀리면 15분 잠금
- **승인 흐름**: 담당자의 새 제품·수정·삭제·브랜드 정보 변경은 모두 '승인 대기'로 들어가고, 관리자가 승인해야 반영. 새 제품은 승인 때 일련번호(브랜드코드-다음 번호) 자동 부여. 관리자가 직접 고치면 바로 반영
- **메뉴 순서**: 홈 · 브랜드 정보 · 제품 관리 · 추천·핫딜 신청 · 제품 리스트 · 계정 › 비밀번호 변경. 로그인·비밀번호 변경 후에는 홈으로
- **홈** (`/`, `app/partners/page.tsx`): TO 노출 상태 띠(노출 중 / 신청 확인 중 / 미노출 + 노출 신청 바로가기) · 확인할 일(첫 제품 등록, 노출 신청, 반려된 제품·브랜드 정보·추천·핫딜, 가격·사진 없는 제품 — 해당될 때만) · 숫자 3개(크리에이터에게 보이는 제품, 승인 기다리는 요청, 추천·핫딜 진행 중) · 최근 진행 상황(작업 기록 중 브랜드에 의미 있는 것만) · 진행 방법 4단계. 크리에이터 상담 신청 수·선택 제품은 브랜드에 보여 주지 않음
- **제품 관리** (파트너 메뉴 `/my`): 등록 `/my/new` · 정보 수정 `/my/<id>` · 삭제 — 모두 관리자 승인 후 반영. 제품마다 **TO 노출** 스위치(승인 없이 바로 반영, 끄면 to.vigtiger.com·제품 리스트·인쇄에서 빠짐)
- **상품 파트너 신청 → 브랜드·계정 한 번에** (admin 제휴 신청 상세 › '브랜드·담당자 계정 만들기', `/applications/<id>/onboard`): 신청서의 브랜드명·카테고리·대표 상품·판매 채널·스토어 주소·담당자 정보로 미리 채운 화면에서 확인 후 저장하면 브랜드 생성 + 담당자 계정 발급(임시 비밀번호 안내문) + 신청서 연결(`applications.partner_brand_id`)·상태·메모까지 처리. 이름이 비슷한 브랜드가 이미 있으면 '기존 브랜드에 연결 + 계정만 발급'을 먼저 제안
- **브랜드 TO 노출 신청** (파트너 [브랜드 정보]): 지금 노출 중이면 '노출 중지 신청', 아니면 '노출 신청' → admin [승인 대기]에서 처리(또는 브랜드 화면에서 '리스트에 노출'을 직접 바꾸면 신청도 함께 처리). 브랜드 이름·영문 이름·코드는 다른 브랜드와 겹치면 저장되지 않음
- **추천·핫딜 신청** (파트너 메뉴 `/promo`): 게시 중 제품을 이번 주 추천 또는 핫딜로 신청(희망 기간·핫딜 문구·전달 내용) → admin [추천·핫딜] 맨 위 '브랜드 신청'에서 올리기/반려. 핫딜은 신청한 문구·마감일이 그대로 들어감 (`to_promo_requests`)
- 브랜드의 모든 신청(제품 등록·수정·삭제, 브랜드 정보, 노출, 추천·핫딜)은 슬랙 알림 + 메뉴 배지 + 관리 홈 '오늘 확인할 일'에 함께 잡힘
- **가격·판매 조건**: 정가 · 온라인 판매가 · 공구가 · 판매 수수료(%) · 자사몰 공구 진행(진행/안 함/협의) · 사은품 · 기타 사항 — 브랜드와 관리자만 보고 크리에이터용 화면에는 나오지 않음. 수정은 다른 항목처럼 승인 후 반영
- **제품 리스트**: 관리 `/to/catalog`(분류·브랜드·제품 지원·검색), 파트너 `/catalog`(자기 브랜드) — 게시 중 제품을 카드로 보여 주는 게 기본, `인쇄/PDF로 보기`(`…/print`, 같은 조건)에서 게시 중 제품으로 PDF와 같은 모양의 리스트를 만들고, 브라우저 인쇄로 A4 PDF 저장
- **초기 데이터**: `data/partners-seed.json` (2025-11-05 판 TO 제품 리스트 PDF에서 추출, 브랜드 92 · 제품 374) + 이미지 `public/partners-seed/`. 브랜드 표가 비어 있을 때 관리 사이트 [티오 파트너스] 첫 접속 시 한 번 자동 입력
- **DB**: `partner_brands`, `partner_users`(scrypt 해시), `to_products`, `partner_events`(작업 기록) — 모두 RLS 켜짐·정책 없음(서버 전용). 새 이미지는 Supabase Storage `partners` 버킷
- 새 요청이 들어오면 슬랙(SLACK_WEBHOOK_URL)으로 알림

## 홈페이지 ↔ 티오·파트너스 연결

- 모든 홈페이지 화면 맨 위 '패밀리 사이트' 띠: 티오 제품 리스트 · 브랜드 파트너스 (`components/Family.tsx`)
- 홈: '크리에이터라면 → 티오 / 브랜드라면 → 파트너스' 두 갈래 카드 (티오 쪽은 제품 미리보기 4개 — 이번 주 추천 → 핫딜 순, 둘 다 없으면 방문할 때마다 서로 다른 분류에서 무작위)
- TO 서비스 페이지: 첫 버튼이 to.vigtiger.com 제품 리스트·상담신청, 브랜드용 파트너스 로그인 링크
- 협업 문의 영역·바닥글·신청서(크리에이터·상품 파트너) 위 안내에도 바로가기
- 상품 파트너 신청서 위에 티오 소개(`ToBrandIntro`: 짧은 설명 · 참여 순서 3단계 · 서비스 소개/제품 리스트 링크, 새 창)
- 클릭은 GA4 `family_site_click` 이벤트(site · placement · path)로 남아 어디서 넘어가는지 볼 수 있어요. 같은 창에서 이동

## 티오 크리에이터 사이트 (to.vigtiger.com)

크리에이터가 티오 제품을 보고 바로 신청하는 공개 사이트입니다. 메뉴: TO 서비스 소개 `/` · TO 제품 리스트 `/products` · 상담신청 `/apply` · 회사소개 `/about`.

- **제품 리스트**: 이번 주 추천 → 핫딜 → 전체 제품(분류 탭 + 검색, 분류 → 브랜드 → 제품 순). 게시 중(승인) 제품과 사용 중인 브랜드만 보이고, 내용은 TO 파트너스 데이터를 그대로 씁니다.
- **이번 주 추천 · 핫딜 노출**: admin [티오 파트너스 › 추천·핫딜] `/to/promo`에서 제품을 찾아 올리기·내리기·순서 바꾸기, 핫딜은 카드 문구와 마감일(다음 날부터 자동으로 빠짐), '모두 내리기'. 비어 있으면 사이트에서 그 묶음이 숨겨집니다. (`to_products.pick_week/pick_sort/hot_deal/hot_sort/hot_note/hot_until`)
- **찜하기**: 제품 카드의 ♡로 찜(로그인 없이 그 브라우저에 저장, `components/tosite/wish.ts`). 찜이 있으면 화면 아래 '찜한 제품 N로 상담신청' 바로가기가 떠요.
- **상담신청**: 이름·연락처·채널 정보 + **써보고 싶은 브랜드·제품 최대 2곳 — 리스트에 없으면 고르지 않고 메모에만 적어도 됨(브랜드도 메모도 없으면 막음)** + 콘텐츠 형태. 고르는 방법은 ① 찜한 제품에서 최대 2개 체크 ② 드롭다운으로 직접 고르기, 두 가지. 같은 브랜드를 두 번 고르려면 서로 다른 제품이어야 해요. 제품 카드의 '신청하기'로 들어오면 그 제품이 찜되고 첫 번째로 골라져 있습니다. 서버에서 게시 중인 브랜드·제품인지 다시 확인한 뒤 `applications`(type `to`)에 저장 → admin [제휴 신청]의 'TO 신청' 탭에서 다른 신청과 함께 처리 · CSV · 슬랙 알림.
- 데이터는 5분 캐시, 관리자 화면에서 제품·브랜드·추천·핫딜을 바꾸면 즉시 갱신(`revalidateTag("to-site")`).

## 환경변수 (Vercel 프로젝트 설정)

| 이름 | 값 | 용도 |
| --- | --- | --- |
| `SUPABASE_URL` | Supabase 프로젝트 URL | 공통 |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase publishable(공개) 키 | 신청서 등록 |
| `SUPABASE_SECRET_KEY` | Supabase secret 키 (`sb_secret_…`), **Sensitive** 로 저장 | 관리자 페이지 조회·수정 |
| `ADMIN_PASSWORD` | 관리자 페이지 비밀번호, **Sensitive** 로 저장 | 관리자 로그인 |
| `SLACK_WEBHOOK_URL` | (선택) 슬랙 Incoming Webhook 주소, **Sensitive** 로 저장 | 새 신청 슬랙 알림 |
| `NEXT_PUBLIC_GA_ID` | (선택) GA4 측정 ID. 비우면 코드 기본값 `G-17F4EG2VG3`(Google 태그 ID) 사용 | 방문 분석 |
| `NEXT_PUBLIC_SITE_URL` | (선택) 대표 주소. 기본값 `https://vigtiger.com` | SEO |

비밀번호나 secret 키를 바꾸면 기존 관리자 로그인은 모두 풀립니다.

## 방문 분석 (Google Analytics 4)

공개 페이지(한/영)에 Google 태그 `G-17F4EG2VG3` 이 실립니다(`components/Analytics.tsx`). 데이터는 GA4 속성 `G-17F4EG2VG3` 에 쌓입니다. 측정 ID가 아닌 **태그 ID**를 넣어야 하며, 대상 ID만 넣으면 스크립트가 404로 실패합니다. 다른 속성으로 바꾸려면 `NEXT_PUBLIC_GA_ID` 를 설정하고 다시 배포하세요. 관리자 페이지에는 싣지 않습니다.

- 페이지 이동은 GA4 '향상된 측정'의 브라우저 기록 기반 페이지 변경으로 자동 집계됩니다.
- 신청서 접수에 성공하면 `generate_lead` 이벤트를 보냅니다 (매개변수 `form_type`: creator·advertiser·partner, `form_lang`: ko·en). 이름·연락처 등 개인정보는 보내지 않습니다.
- 개인정보처리방침 6조에 쿠키·행태정보 수집과 거부 방법을 적어 두었습니다.

## 로컬 실행

```bash
cp .env.example .env.local   # 값 채우기
npm install
npm run dev                  # http://localhost:3000
```

## vigtiger.com 연결

Vercel 프로젝트 → Settings → Domains 에서 `vigtiger.com`, `www.vigtiger.com` 을 추가하고 안내되는 DNS 레코드를 도메인 관리 업체에 등록하면 됩니다. 연결 후 `NEXT_PUBLIC_SITE_URL` 도 설정하세요.

### 계정 권한

| 계정 | 로그인하는 곳 | 만드는 사람 | 할 수 있는 일 |
| --- | --- | --- | --- |
| 대표 관리자 | admin (관리자 비밀번호) | — (환경변수 `ADMIN_PASSWORD`) | 전부 + 직원 계정 발급·재발급·중지·삭제 |
| 직원 계정 | admin | 대표 관리자 ([설정 › 직원 계정]) | 업무 관리 전부 + 브랜드 담당자 계정 관리. 직원 계정 관리는 불가, 내 비밀번호 변경만 |
| 브랜드 담당자 | partners | 대표 관리자·직원 (브랜드 화면) | 자기 브랜드 제품 등록·수정·삭제 요청, 브랜드 정보 수정 요청 |

이메일은 직원·브랜드 계정 전체에서 하나만 쓸 수 있고, 직원 계정은 partners에, 브랜드 계정은 admin에 로그인할 수 없습니다.

## 신청 접수 확인 메일 (신청자에게)

홈페이지 신청서 3종과 to.vigtiger.com 상담신청을 제출하면, 신청자 이메일로 "접수되었어요" 메일과 신청 내용 요약이 자동으로 가요 (`lib/confirmMail.ts`, `lib/mail.ts`).
- 구글 워크스페이스 Gmail(SMTP + 앱 비밀번호)로 발송: cs@vigtiger.com 계정으로 로그인해 별칭 `no-reply@vigtiger.com` 이름으로 보냄. Vercel 환경변수(Sensitive): `GMAIL_USER`(cs@vigtiger.com), `GMAIL_APP_PASSWORD`. 답장 주소(Reply-To)는 넣지 않음 — no-reply@가 cs@의 별칭이라 답장은 cs@ 받은편지함으로 들어감 (`MAIL_FROM`, `MAIL_REPLY_TO`는 바꿀 때만)
- 환경변수가 없으면 보내지 않음. 메일이 실패해도 신청은 정상 저장
- 같은 주소로 1시간에 3건 넘게 들어오면 회신 생략 (남의 주소로 메일을 반복해 보내는 악용 방지)


## 화면 개선 (2026-12)
- **글꼴**: Apple SD Gothic Neo가 기본, 없는 기기(윈도우·안드로이드)에서는 자체 호스팅한 Pretendard(`public/fonts/pretendard`, `app/fonts.css`, OFL)로 보입니다. 구글 폰트 외부 호출은 없앴어요. 맥·아이폰은 Pretendard를 내려받지 않아요(쓰는 글자 범위만 필요할 때 받음).
- **공유 미리보기 이미지**: 홈페이지 `public/og/vigtiger.png`(`lib/meta.ts`의 `OG_IMAGES`, 페이지별 openGraph에도 넣어야 함), 티오·파트너스·admin은 각 폴더의 `opengraph-image.png`/`twitter-image.png`.
- **홈 첫 화면 그림**(`MockFrame`): 실제 크리에이터 영상은 저작권 때문에 쓰지 않고 도형으로 그린 촬영 공간 예시 그림. 벽의 빈 액자가 '미리 협의한 자리'이고 광고가 처음 한 번만 얹힘(움직임 줄이기 설정 존중).
- **홈 구성**: '누구와 일하나요' 카드 섹션은 서비스·문의 섹션과 겹쳐서 뺐고, 상단 메뉴의 '협업 문의'(상담 신청과 같은 곳) 제거. 섹션 위 영어 대문자 소제목 제거.
- **티오 홈**: 첫 화면 오른쪽에 제품 사진 4장(추천·핫딜과 겹치지 않게, 분류가 다른 제품을 방문마다 무작위), 추천과 핫딜을 각각 표시. 70% 수치는 출처(골드만삭스 리서치, 2023) 표시. 카드의 일련번호는 뺌(신청서 드롭다운에는 그대로).
- **파트너스 로그인**: 입점 신청 안내·링크와 비밀번호 문의(cs@) 추가.
- **admin 홈 '오늘 확인할 일'**: 할 일 있는 것만 카드로, 처리 끝난 것은 아래 한 줄. 계정 미발급 브랜드 수 추가.
- **휴대폰**: 옆으로 미는 메뉴는 오른쪽 끝을 흐리게 하고 지금 메뉴가 보이도록 자동 이동(`components/admin/SideScroll.tsx`), 숫자 카드 2~3열.

## 애드버추얼 상품소개서 PDF (2026-12)

- 파일: `public/files/advirtual-brochure-ko.pdf`, `public/files/advirtual-brochure-en.pdf`
- 링크: 홈 애드버추얼 블록("자세히 보기" 옆), `/services/advirtual` 히어로 버튼 아래. 한국어 페이지는 한글판, 영어 페이지는 영문판.
- 받는 파일 이름은 `next.config.ts` headers의 Content-Disposition에서 정합니다(한글판: 애드버추얼_상품소개서.pdf).
- 원본은 Claude 슬라이드 "애드버추얼 상품소개서" / "Advirtual Product Introduction (English)". 슬라이드를 고치면 PDF로 내보내 같은 이름으로 덮어쓰고, 용량이 바뀌면 `lib/brochure.ts`의 size도 고칩니다.

## TO 제안 메일 (티오픽, 2026-12)

관리 사이트 **콘텐츠 › TO 제안 메일**(`/mails`). 매월 둘째·넷째 화요일에 크리에이터에게 스티비로 보내는 제품 제안 메일의 초안을 만듭니다.

- 일정: 발송일 5일 전 목요일 09:07(한국 시간) 버셀 예약 실행(`vercel.json` schedules `tomail-draft` → `/api/tomail-draft`)이 그 회차 초안을 만듭니다. 이미 있으면 건너뜀. 슬랙 알림(SLACK_WEBHOOK_URL).
- AI: 클로드 API(`ANTHROPIC_API_KEY`, 모델은 `TOMAIL_MODEL`, 기본 claude-sonnet-5-5). AI는 주제·제품(P번호로만)·문구만 JSON으로 주고, 메일 모양과 링크는 `lib/tomail/render.ts`가 만듭니다.
- 후보 점수(`lib/tomail/candidates.ts`): 최근 90일 상담 신청 횟수, 새 제품(21일), 핫딜, 이번 주 추천. 직전 3회 메일에 들어간 제품은 제외.
- 메일 HTML: 스티비 "HTML 에디터로 만들기"용. `<style>`을 못 써서 휴대폰 기준 한 겹 표·인라인 스타일. 치환자 `$%unsubscribe%$`, `$%permalink%$`, 미리 보기 문구 `id="$stb-htmlv3$"`.
- 이미지: 제품 사진 `/mail-img/<제품id>.jpg`(webp→jpg), 회차 대표 이미지 자동 `/mail-img/hero/<id>_<id>_<id>.jpg`(제품 3개 콜라주) 또는 직접 올린 이미지(Supabase partners/tomail/).
- 보안: `CRON_SECRET`이 있으면 예약 실행 요청의 Bearer 확인, 없으면 vercel-cron 요청만 받음(같은 회차는 한 번만 만들어짐).
- 테이블: `to_mails` (send_date 고유, status draft/ready/sent, doc jsonb).
- 목록 관리(`app/admin/mails/MailActions.tsx`): 회차 상태(비어 있음·만들기 실패·검토 대기·검토 끝·발송함, `lib/tomail/state.ts`)마다 할 수 있는 일만 버튼으로 보여 줌. AI로 초안 만들기/다시 만들기(내용이 있으면 확인 후), 수정, HTML 복사, 발송함으로 표시(확인), 삭제(검토 대기·빈 회차만, 확인). 휴대폰에서는 표가 카드로 쌓임.
- 발송함으로 표시할 때 "TO 사이트 이번 주 추천을 이 메일 제품으로 바꾸기"(기본 켬)를 고르면 `lib/tomail/picks.ts`가 기존 추천(pick_week)을 모두 내리고 메일 순서대로 올림. 숨김·승인 전 제품은 건너뜀, 핫딜은 그대로. 작업 기록 `promo_pick_from_mail`, `to_mails.picks_applied_at`. 보낸 회차는 목록·편집 화면의 "TO 추천으로 (다시) 올리기"로 언제든 다시 적용.

## 인사이트 매일 메일 구독 (2026-12)

- 구독 칸(`components/InsightSubscribe.tsx`): 인사이트 첫 화면·업계 동향/Hot Contents 목록·각 글 아래. 이메일 + [필수] 동의 → `/api/insights/subscribe` → 확인 메일(이중 확인). 확인·수신거부 화면(`/insights/subscribe?t=`, `/insights/unsubscribe?t=`)은 버튼을 눌러야 처리(메일 보안 프로그램이 링크를 미리 열어도 처리되지 않게).
- 발송: 평일 09:47 `/api/insight-mail/first`(두 글 모두 게시됐을 때), 10:17 `/api/insight-mail/final`(하나라도 게시됐으면 + 남은 사람 + 개인정보 정리). 같은 날 같은 사람에게 한 번만(`insight_mail_log`). 보내는 계정은 lib/mail.ts(구글 워크스페이스, GMAIL_USER). 원클릭 수신거부 헤더(List-Unsubscribe) 포함.
- 개인정보: 수신거부 30일 뒤, 7일 동안 확인하지 않은 신청은 자동 삭제. 개인정보처리방침(lib/pages.ts) 반영.
- 관리: 관리 사이트 콘텐츠 › 인사이트 구독자(`/insights/subscribers`) — 구독자 목록·상태, 발송 기록, 테스트 메일, 지금 보내기, 메일 미리 보기.
- 로컬 테스트: `MAIL_DEV_LOG=1`이면 실제로 보내지 않고 /tmp/dev-mails.jsonl에 기록.
- 구글 워크스페이스 발송 한도(하루 약 2,000통)를 넘을 만큼 구독자가 늘면 전용 메일 발송 서비스로 옮겨야 함.

## 뉴스레터 수신자 · 티오픽 스티비 연동 (2026-12)

- 관리자 **뉴스레터 › 수신자 관리** (`/newsletter`): 탭 두 개.
  - **티오픽**: 채널이 협업 제안 수신용으로 공개한 이메일을 우리가 직접 모아 넣는 목록. 한 명 추가 / 여러 명 붙여넣기(이메일, 채널명, 채널 주소), 정보 수정, 수신거부 처리, 삭제(잘못 넣은 주소만, 스티비에서도 지움). 추가하면 스티비 주소록에 바로 들어감(`lib/topick/`, 스티비 API v2). 공개 사이트에는 신청 칸 없음.
  - **인사이트**: vigtiger.com에서 직접 구독 신청. 확인 메일 없이 바로 구독 + 가장 최근 발행본을 첫 메일로 보냄.
- 수신거부가 항상 우선: 스티비에서 수신거부 → 웹훅 `POST /api/stibee/webhook?key=<STIBEE_WEBHOOK_SECRET>`(바로)과 매일 04:23 `topick-sync`(놓친 것)으로 가져옴. 수신거부한 주소는 다시 넣어도 받는 중이 되지 않음. 스티비에 이미 있던 주소는 덮어쓰지 않고 맞추기로 상태 확인.
- 수신거부 30일이 지나면 채널 정보는 지우고 이메일만 수신거부 기록으로 남김.
- 연결 상태·연결 방법·자동 실행 일정은 관리자 **설정 › 시스템 설정** (`/settings/system`).
- 환경변수: `STIBEE_API_KEY`(민감), `STIBEE_LIST_ID`, `STIBEE_WEBHOOK_SECRET`(16자 이상).
- 표: `topick_subscribers`, `newsletter_sync_log` (RLS 켜고 정책 없음 → 비밀 키로만 접근).

## 티오픽 성과 측정과 개선 (2026-12)

- 화면: 관리자 **뉴스레터 › 티오픽 메일 › 성과** (`/mails/performance?d=발송일`). 측정 기준 설명은 **설정 › 시스템 설정**에만 둠.
- 유입 기록: 메일 링크의 `utm_campaign=topick_YYYYMMDD`, `utm_content=제품 ID 앞 8자리`를 `components/tosite/MailSource.tsx`가 브라우저에 30일 기억 → 상담 신청 때 `applications.source`로 저장. 방문은 `POST to.vigtiger.com/visit` → `topick_visits`(회차·누른 자리·시각만).
- 문의 연결(`lib/tomail/attribution.ts`): 확인(유입 기록 있음) / 추정(받은 주소로 발송 후 7일 안에 신청). 저장하지 않고 볼 때마다 계산.
- 스티비 숫자(`to_mails.stats`): 이메일 API(프로 요금제부터)로 매일 04:23 최근 3주 회차 갱신, 안 되면 화면에서 직접 입력.
- 개선(`lib/tomail/review.ts`): 초안을 만들기 직전에 직전 회차 성과를 AI가 분석 → `to_mails.review.next`(반영할 점)와 숫자를 초안 프롬프트에 넣음. 담당자가 고친 내용(`edited_at`)은 자동 분석이 덮어쓰지 않음. AI에 신청자 개인정보는 보내지 않음.
- 후보 점수: 지난 반응이 있던 제품 가산, 2회차·반응 30점 이상 쌓이면 분류 가산(-2~+3).
- DB 변경: `supabase/migrations/20261222_topick_performance.sql`.

## 인사이트 구독 — 상단 한 줄 신청 (2026-12)

- `InsightSubscribeInline`(`components/InsightSubscribe.tsx`): 인사이트 첫 화면·목록의 소개 글 아래, 각 글의 도입 아래. 입력을 시작하면 필수 동의가 펼쳐짐. 하단 구독 칸은 그대로.
- 이미 구독한 브라우저이거나 인사이트 메일 링크(`utm_source=insight_mail`)로 들어오면 신청 칸 대신 안내 한 줄만 보임.
- 어디서 신청했는지: 구독자 목록의 신청 경로에 상단 신청은 `· 상단`이 붙고, GA4 이벤트 `newsletter_subscribe`의 `placement`(top·bottom)로도 비교.

## 티오 첫 화면 '크리에이터 커머스 노트' (2026-12)

- 인사이트 글을 티오에 복사하지 않고, 크리에이터에게 맞는 소식만 `insight_posts.creator_notes`(`[{title, tip}]`, 글당 0~2건)에 짧게 적어 to.vigtiger.com 첫 화면 소개 바로 아래(이번 주 추천 제품 위)에 최신 3건(휴대폰 2건)을 보여 줌. 누르면 홈페이지 원래 글(새 창). 맞는 소식이 없는 날은 직전 노트가 남음.
- 아침 초안 예약 작업 두 개가 함께 쓰고, 관리자 인사이트 편집 화면에서 고치거나 비울 수 있음. 게시된 글의 노트만 보임.
- 성과: GA4 이벤트 `creator_note_click`, 홈페이지 유입 `utm_source=to&utm_campaign=creator_note`.
- DB 변경: `supabase/migrations/20261222_creator_notes.sql`.

## 티오 제품 승인: 새 제품과 정보 수정 (2026-12)

- 새 제품: 등록 → 승인(노출 시작) / 반려(노출 안 함). 기존 제품: 정보 수정 → 승인(새 정보로 노출) / 반려(기존 정보 계속 노출). 모두 `/to/review` 한 화면(탭: 전체 · 새 제품 · 정보 수정 · 삭제·브랜드 · 처리한 수정안)에서 처리하고, 버튼에 결과를 적음. 목록은 모든 요청이 같은 줄 모양이고 '확인하기'로 들어간 상세 화면에서만 처리: 새 제품·브랜드가 올린 수정·삭제 `/to/review/<제품 id>`, 브랜드 요청 `/to/review/brand/<브랜드 id>`, 직원이 올린 수정안 `/to/updates/<id>`.
- 계정이 없는 브랜드의 제안서는 직원이 `/to/updates/new`에서 제품을 찾아 수정안을 올리고(목록에 없으면 새 제품을 승인 대기로 등록), 상품 담당자가 `/to/updates/<id>`에서 지금/승인 후 모습을 비교해 항목별로 승인하거나 반려. 반려한 수정안은 다시 올릴 수 있음.
- `to_product_updates`: `changes`(아직 승인 안 한 항목), `checks`(확인할 점 — `field`가 있으면 확인 표시 전에는 그 항목 승인 불가), `applied`(승인 기록). 제품당 대기 중인 수정안은 하나. RLS 켜짐·정책 없음(서버 전용). 브랜드가 올린 요청은 기존처럼 `to_products.pending_changes`.
- 새 제품을 승인 대기로 올릴 때 적은 근거 자료·확인할 점도 같은 표에 `changes` 없이 저장하고 새 제품 상세 화면에 표시. 확인이 남은 채 승인하면 정보 수정 탭에 남고, 반려하면 함께 닫힘.
- 화면을 연 뒤 제품이나 수정안이 바뀌면 저장하지 않고 새로 고침을 안내. 사용 방법 설명은 **설정 › 시스템 설정**에만 둠.

## 파트너스: 상품 제안서 AI 분석 등록 (2026-12)

- 화면: `/my/import`(첨부) → `/my/import/<id>`(확인·수정) → 고른 제품만 등록·수정 요청 → admin 승인 대기. 진입: 제품 관리, 제품 등록 화면의 '상품 제안서를 AI가 분석해 제품 등록하기'.
- 흐름: `prepareImportAction`이 비공개 버킷 `proposals`의 서명된 주소를 주고 브라우저가 바로 올림(버셀 4.5MB 제한 때문) → `analyzeImportAction`(최대 300초)이 내려받아 분석하고 원본을 지움 → 결과는 `to_product_imports.result`에 보관.
- 읽기(`lib/partners/proposal/read.ts`): PDF는 그대로 전달하고 안의 사진은 `unpdf`로 꺼냄(글자 그림·쪽 전체 그림 제외), 엑셀·PPT·워드는 압축을 풀어 글과 사진(시트 행·슬라이드 위치)을 꺼냄. 숨긴 엑셀 시트는 읽지 않음.
- 분석(`analyze.ts`): `callClaude`(TOMAIL_MODEL과 같은 모델). 공급가·마진율은 어떤 칸에도 넣지 않고 확인할 점으로만. 글자로 읽은 자료는 가격이 원문에 있는지, 링크가 원문에 있는지 대조. 제품 지원 방식이 자료에 없으면 비워 두고 안내. 조건부면 조건(`support_note`)도 뽑음.
- 이미 등록된 제품이면 지금 정보에 제안서 값을 얹어 '정보 수정 요청'을 기본으로 제안. 새 제품에는 근거 파일 이름과 확인할 점을 `to_product_updates`로 함께 넘김.
- 한도: 파일 5개·합계 20MB·브랜드당 하루 20번. 실패 이유는 admin 시스템 설정에만 표시.
- '저장만 하기'(제안서 결과 화면·직접 등록 화면): 새 제품을 `to_products.status = 'draft'`로 저장. 파트너스 제품 관리의 '저장됨' 단계에 보이고, 제품별 또는 한 번에 승인 요청. `listProducts`는 기본으로 draft를 빼므로 관리 사이트·티오에는 보이지 않음(브랜드 화면만 `drafts: true`). 딸린 확인할 점은 `to_product_updates.status = 'draft'`였다가 요청하면 `pending`.
- 이미 게시된 제품의 수정은 저장만 하면 분석 결과(`result.saved`)에 남고 '이어서 하기'로 보임.
- 제품 관리의 진행 단계(`STAGES`·`stageOf`): 저장됨 → 담당자 승인 요청 → 담당자 승인 → TO 서비스 노출. 노출은 승인 + 제품 'TO 노출' 켜짐 + 브랜드 노출일 때. 반려·숨김은 단계 밖.

## 상품 제안서 AI 분석 (파트너스·관리 사이트 공용)

- 처리: `lib/partners/proposal/run.ts`(올리기·분석), 화면: `components/partners/import/`. 관리 사이트는 `/to/updates/import`에서 브랜드를 고르고 올리며, 결과는 승인 대기로 들어감 (`to_product_imports.by_admin = true`, 브랜드 화면에는 안 보임).
- 큰 파일: 모두 합쳐 20MB가 넘거나 50쪽이 넘는 PDF는 `lib/partners/proposal/shrink.ts`가 브라우저에서 줄여 올림. PDF는 쪽 그림·글·사진을 담은 `.pack`(zip), 오피스 파일은 글과 작은 사진만. 원본은 500MB까지.
- 긴 PDF는 40쪽씩 나눠 동시에 분석하고 같은 제품은 합침 (앞 120쪽까지).
- `public/pdfjs`는 `pdfjs-dist`의 legacy 빌드 복사본. 버전을 올리면 함께 다시 복사해야 함 (`pdf.min.mjs`, `pdf.worker.min.mjs`, `cmaps`, `standard_fonts`, `iccs`, `wasm`).
- 승인 대기 여러 개 승인: `bulkApproveAction` (`app/admin/to/updates/actions.ts`). 화면에서 본 뒤 바뀐 요청은 건너뛰고, 확인할 점이 걸린 항목은 반영하지 않음.
