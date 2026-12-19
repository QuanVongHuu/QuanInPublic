---
title: MCP Gateway
subtitle: Một điểm truy cập duy nhất dành cho AI Agent
---

<div class="toc-box" markdown="1">
<p class="toc-box__label">Mục lục</p>

* TOC
{:toc}
</div>

# 1. Giới thiệu
## 1.1. Khi AI Agent không còn là chatbot thông minh
Một năm trước, mình vẫn dùng AI chủ yếu để hỏi đáp các kiến thức phổ thông. Nhưng giờ thì khác rồi, AI Agent đã có thể tự đọc log trên Kubernetes, tự tra lineage trên OpenMetadata, thậm chí tự kích hoạt lại một DAG trên Airflow. Thứ giúp AI Agent kết nối với các công cụ này còn được gọi là **Model Context Protocol (MCP)**. Bạn cứ hình dung MCP như là một đầu USB, là giao thức chuẩn để kết nối chuột, bàn phím của bạn vào máy tính. Vậy thì với mỗi hệ thống (Airflow, dbt, Spark...) được bọc bởi một *MCP server*, AI Agent cứ lấy mà kết nối vào và dùng công cụ khi cần.

![MCP like a USB]({{ '/assets/img/mcp-usb.png' | relative_url }})
*Nguồn ảnh: Muhil Varnan V., ["What is an MCP Server? A friendly introduction for the Agentic AI world"](https://medium.com/@muhilvarnan.v/what-is-an-mcp-server-a-friendly-introduction-for-the-agentic-ai-world-50eacd573d8e), Medium.*

Nghe rất tiện. Nhưng thử đặt mình vào vị trí người quản lý hạ tầng của một nhóm dữ liệu có 5 hệ thống: **Kubernetes**, **Spark History Server**, **OpenMetadata**, **dbt** và **Airflow**. Năm hệ thống là năm MCP server, năm địa chỉ khác nhau, năm kiểu đăng nhập khác nhau. Và người đang truy cập vào không còn là một kỹ sư đang chịu trách nhiệm cho từng lệnh mình gõ, mà là một chương trình chạy 24/7, ra quyết định dựa trên đầu ra của một mô hình ngôn ngữ. Lúc này câu hỏi không còn là "agent có làm được không", mà là: ___agent nào được dùng công cụ nào, và làm sao biết nó đã làm gì?___

## 1.2. Thế giới đang quản trị AI Agent ra sao?
Câu hỏi này không phải của riêng nhóm mình đặt ra. Trong năm 2026, nhà làm luật, cơ quan tiêu chuẩn và doanh nghiệp đều đang loay hoay với việc vừa tận dụng được AI để lấy lợi thế mà vẫn phải đảm bảo về mặt quản trị rủi ro.

**1) [Luật Trí tuệ nhân tạo của Việt Nam](https://hethongphapluat.com/law-no-134-2025-qh15-dated-december-10-2025-on-artificial-intelligence.html).** Hiệu lực từ 1/3/2026, luật Việt Nam đặt ra nguyên tắc chung là *con người phải giữ được quyền kiểm soát và can thiệp vào quyết định, hành vi của hệ thống AI* (Điều 4). Với hệ thống rủi ro cao, nhà cung cấp còn phải lưu nhật ký hoạt động (Điều 14). Nhìn sang phía châu Âu, AI Act của EU cũng quy định rằng hệ thống rủi ro cao phải tự động ghi log ([Điều 12](https://artificialintelligenceact.eu/article/12/)) và phải để con người giám sát được ([Điều 14](https://artificialintelligenceact.eu/article/14/)). Một agent nội bộ của công ty chưa chắc bị xếp vào nhóm rủi ro cao, nhưng hướng đi chung đã rõ ràng, là phải kiểm soát được, và phải truy vết được.

**2) Framework hướng dẫn gợi ý cách làm.** Singapore có hẳn một [khung quản trị dành riêng cho agentic AI](https://www.imda.gov.sg/-/media/imda/files/about/emerging-tech-and-research/artificial-intelligence/mgf-for-agentic-ai.pdf). Framework này khuyên mỗi agent nên có danh tính riêng, được quản lý tập trung, và chỉ có quyền tối thiểu. Đáng chú ý hơn, nó gợi ý rằng MCP có thể đóng vai trò một *lớp quản trị*, vì MCP nằm ngay giữa agent và các hệ thống của doanh nghiệp.

**3) Tiêu chuẩn kỹ thuật còn bỏ ngỏ.** Tháng 2/2026, NIST (viện tiêu chuẩn của Mỹ) công bố một [bản thảo về danh tính và phân quyền cho AI Agent](https://csrc.nist.gov/pubs/other/2026/02/05/accelerating-the-adoption-of-software-and-ai-agent/ipd). Phần lớn nội dung là câu hỏi gửi tới cộng đồng, trong đó có câu hỏi là **“làm sao xác lập ‘quyền tối thiểu’ cho một agent, khi không đoán trước được hết những việc nó sẽ cần làm?”** Ở thời điểm mình viết bài này, mình chưa thấy NIST công bố bản chính thức nào.

**4) Chặng đường tiến tới AI Governance còn xa.** Trong một [khảo sát 102 doanh nghiệp của VentureBeat](https://venturebeat.com/security/17-of-40-teams-that-say-they-enforce-ai-agent-permissions-still-share-the-credentials-behind-them) hồi tháng 9/2026, 45 nơi vẫn để các agent dùng chung thông tin đăng nhập ở mức độ nào đó, và chỉ 14 nơi thu hồi được quyền của agent trong vài phút. Mẫu này còn nhỏ và không đại diện cho cả ngành, nhưng nó cho thấy chuyện phân quyền cho agent trên thực tế còn khá lỏng lẻo.

## 1.3. Câu hỏi nghiên cứu
Từ bối cảnh trên, cả bài viết xoay quanh một câu hỏi:

> **Khi AI Agent truy cập nhiều hệ thống dữ liệu qua MCP, làm thế nào để giới hạn mỗi agent ở đúng những công cụ nó được phép dùng, và chứng minh được điều đó bằng log có thể kiểm tra lại?**

Mình tách nó thành ba câu hỏi nhỏ:

**1) Phân quyền:** một gateway duy nhất có áp được đúng quyền của *từng agent* trên *từng công cụ*, và mặc định từ chối phần còn lại không?

**2) Gián tiếp:** nếu một Pod khác trong cụm bị chiếm quyền, nó có gọi thẳng vào backend mà không qua gateway được không?

**3) Truy vết:** chỉ nhìn vào log, có trả lời được agent nào đã gọi công cụ nào, được cho qua hay bị chặn không?

Câu hỏi đang dừng ở mức *công cụ*, chưa bàn tới mức chi tiết trên từng tài nguyên (ví dụ agent được gọi `trigger_dag`, nhưng với DAG nào?), cũng không bàn chuyện agent bị lừa bằng `prompt injection`. MCP Gateway có thể hạn chế tối thiểu hậu quả của một agent bị lừa, chứ không ngăn được việc nó bị lừa.

## 1.4. Năm vấn đề của MCP và AI Agent
Khi agent nối thẳng tới từng MCP server, mình và Huy (teammate của mình trong project này) cùng sự hướng dẫn của anh *Đinh Văn An* liệt kê ra được năm vấn đề.

**1) Xác thực bị phân tán.** Kubernetes dùng kubeconfig, Airflow dùng token API, OpenMetadata dùng tài khoản người dùng. Muốn cấp hay thu hồi quyền cho một agent là phải đi năm nơi.

**2) Phân quyền quá đơn giản.** Quyền được cấp theo tài khoản chứ không theo công cụ. Một agent đáng lẽ chỉ cần *quyền xem* DAG, nhưng đã có thông tin đăng nhập Airflow thì nó *kích hoạt* hay *tạm dừng* DAG cũng được luôn.

**3) Không "kiểm toán" được.** Log nằm rải rác ở năm hệ thống, năm định dạng, không có danh tính agent chung để xác định đầu mối. Không thể trả lời câu hỏi "agent nào được phép gọi công cụ nào, bị chặn khỏi công cụ nào?".

**4) Có đường vòng.** Giả sử mình đã làm một lớp chặn ở phần đăng nhập thì vẫn chưa đủ. Mặc định, Kubernetes cho phép mọi Pod gọi được mọi Pod khác. Nếu một Pod bất kỳ trong cụm bị chiếm quyền, nó có thể gọi thẳng vào backend MCP và bỏ qua gateway, nghĩa là không qua xác thực, không qua phân quyền và không để lại log.

**5) Chính sách phân quyền khó kiểm thử.** Muốn test quy tắc phân quyền trên hệ thống thật thì vừa rủi ro, vừa mất công. Không có môi trường thử nghiệm để thực nghiệm lại.

# 2. Mục tiêu
Ý tưởng rất đơn giản: thay vì để agent tự do di chuyển bên trong hệ thống, hoặc chỉ xây dựng một lớp chặn duy nhất ở phần đăng nhập, mình sẽ phân quyền với nguyên tắc **tối thiểu**, và chỉ mở rộng ra khi có request. Đương nhiên sẽ cần phải tracking và ghi log để kiểm soát bất thường.

Dịch sang ngôn ngữ kỹ thuật, mình đặt ra năm mục tiêu cho bản proof of concept (PoC) này:

**1)** Mọi lệnh gọi công cụ của agent đều đi qua một địa chỉ duy nhất: `http://localhost:8080/mcp`.

**2)** Mỗi agent có danh tính riêng, chứng minh danh tính bằng một JWT do Keycloak cấp.

**3)** Quyền được cấp tới *từng công cụ*, theo nguyên tắc **mặc định từ chối** (deny-by-default): không được cho phép rõ ràng thì coi như bị cấm.

**4)** Backend chỉ nhận kết nối từ gateway. Mọi quyết định cho phép/từ chối được ghi lại kèm danh tính agent.

**5)** Cả hệ thống dựng lại được bằng một lệnh trên máy cá nhân.

Về phạm vi, đây là PoC chạy trên cụm Kubernetes cục bộ, chủ yếu dùng bản giả lập cho 21 công cụ của 5 hệ thống, nên gọi công cụ "ghi" như `trigger_dag` cũng không gây hậu quả gì. Mình không xét tính sẵn sàng cao, hiệu năng gateway, hay chuyện agent gọi agent. Những thứ đó để dành cho sau này 😗.

# 3. Thiết kế
## 3.1. Stack
Nguyên tắc đầu tiên mình đặt ra là **ưu tiên cấu hình hơn viết code**. Thay vì tự viết một gateway (và tự gánh luôn trách nhiệm bảo mật cho từng dòng code đó), mình ghép các thành phần mã nguồn mở vốn đã hiểu MCP và các chuẩn bảo mật, rồi *khai báo* hành vi mong muốn bằng file YAML. Đổi lại, hệ thống chỉ làm được những gì các thành phần này hỗ trợ sẵn. Mình chấp nhận đánh đổi đó.

| Thành phần | Vai trò | Phiên bản |
|---|---|---|
| **kind** + Calico | một cụm Kubernetes chạy trong Docker, Calico để luật mạng thật sự có hiệu lực | Kubernetes v1.37.0, Calico v3.33.0 |
| **agentgateway** | gộp 5 MCP server, xác thực token, kiểm tra quyền | v1.5.0 |
| **Keycloak** | cấp token (JWT) và vai trò cho người dùng lẫn agent | 26.2.5 |
| **FastMCP** (Python) | 5 mock MCP server, giả lập 21 công cụ | — |
| **Alloy, Loki, Grafana** | thu log, lưu log, vẽ dashboard allow/deny | — |
| **MCP Python SDK**, MCP Inspector | bộ kiểm thử gọi thật vào gateway | SDK 1.30.0 |

## 3.2. Kiến trúc
Hệ thống gồm năm khối, mỗi khối nằm trong một *namespace* Kubernetes riêng (namespace là cách Kubernetes gom các Pod liên quan vào một nhóm, nhờ đó luật mạng có thể viết theo cả nhóm thay vì theo từng Pod):

**1) Client:** AI Agent hoặc MCP Inspector.

**2) Định danh:** Keycloak.

**3) Gateway:** agentgateway, nơi mọi quyết định bảo mật được tập trung.

**4) Backend:** năm MCP server. Radar, OpenMetadata và Spark History có thêm bản thật; dbt và Airflow dùng mock.

**5) Giám sát:** Alloy, Loki, Grafana.

![Kiến trúc MCP Gateway]({{ '/assets/img/mcp-gateway-architecture.png' | relative_url }})
*Kiến trúc MCP Gateway: agent đi qua gateway trước khi tới các MCP server.*

Giờ thử đi theo một lệnh gọi công cụ, từ lúc agent lấy token đến lúc lệnh gọi được ghi vào log:

**(1) Lấy token.** Agent gửi `client_id` và `client_secret` của nó tới Keycloak theo luồng *client credentials* của OAuth 2.0, tức là agent tự đăng nhập bằng thông tin của chính nó, không cần người dùng nào đứng sau. Keycloak trả về một **JWT** (JSON Web Token): một chuỗi gồm phần dữ liệu (gọi là *claim*) và một chữ ký số do Keycloak ký. Ba claim quan trọng nhất là `aud` (token này dùng cho dịch vụ nào, ở đây là `mcp-gateway`), `azp` (client nào đã xin token, tức là agent nào) và `roles` (danh sách vai trò của agent).

**(2) Gửi yêu cầu.** Agent gửi yêu cầu MCP tới `http://localhost:8080/mcp`, đính token vào header `Authorization: Bearer <token>`. Yêu cầu có thể là `tools/list` (xin danh sách công cụ) hoặc `tools/call` (gọi một công cụ cụ thể).

**(3) Xác thực token.** Gateway tải khóa công khai của Keycloak (qua endpoint JWKS, lưu đệm trong 5 phút) và dùng nó để kiểm tra chữ ký của JWT. Chữ ký đúng nghĩa là token thật sự do Keycloak cấp và chưa bị sửa. Sau đó gateway kiểm tra tiếp token còn hạn không và `aud` có đúng `mcp-gateway` không. Sai bất kỳ điều kiện nào, hoặc không có token, gateway trả `HTTP 401` và dừng ở đây.

**(4) Kiểm tra quyền.** Gateway lấy `roles` trong token và tên công cụ trong yêu cầu, đem so với các quy tắc phân quyền viết bằng CEL. Với `tools/list`, công cụ nào không khớp quy tắc nào sẽ bị lọc khỏi danh sách trả về. Với `tools/call`, không khớp quy tắc nào thì yêu cầu bị từ chối ngay tại gateway, không đi xuống backend.

**(5) Chuyển danh tính và xóa token.** Gateway ghi danh tính đã xác thực vào ba header: `x-forwarded-user` (tên tài khoản), `x-forwarded-groups` (danh sách vai trò) và `x-agent-id` (lấy từ `azp`). Ba header này luôn bị **ghi đè**, nên nếu client tự gửi kèm `x-forwarded-user: admin` thì giá trị đó cũng bị thay bằng giá trị thật trong token. Sau đó gateway **xóa header `Authorization`** rồi mới chuyển yêu cầu xuống MCP server. Backend biết ai đang gọi qua header, nhưng không bao giờ cầm được token gốc. Lỡ một backend bị chiếm quyền thì kẻ tấn công cũng không có token để đem đi gọi hệ thống khác.

**(6) Riêng với OpenMetadata.** OpenMetadata là backend duy nhất tự kiểm tra token, nên thay vì xóa token, gateway đổi token gốc lấy một token mới có `aud` dành riêng cho OpenMetadata (cơ chế *token exchange*, RFC 8693). OpenMetadata nhờ đó tự áp quyền theo đúng người gọi.

**(7) Ghi access log.** Mọi lệnh gọi, dù được cho qua hay bị chặn ở bước (3) hay (4), đều được ghi vào access log của gateway kèm tên người dùng, mã agent, vai trò, target, tên công cụ và mã trạng thái HTTP. Token không bao giờ được ghi vào log.

Thứ tự (3) → (4) → (5) là **không được đảo**. Nếu ghi header danh tính *trước* khi xác thực token, kẻ xấu chỉ cần tự điền `x-forwarded-user: admin` là xong. Phân quyền chỉ có nghĩa khi đứng sau một bước xác thực đáng tin.

Có một chi tiết hơi "lạ" mà bạn cần biết trước: khi agent gọi một công cụ không có quyền, gateway không trả `403 Forbidden` mà trả `400 Bad Request` kèm thông báo `Unknown tool`. Nói cách khác, với agent đó, ___công cụ ấy coi như không tồn tại___. Cách này không để lộ hệ thống có những công cụ gì, nhưng làm lỗi phân quyền trông y hệt lỗi gõ sai tên. Mình sẽ quay lại chuyện này ở [phần giám sát](#57-giám-sát-allowdeny).

## 3.3. Cấu trúc thư mục
Toàn bộ code nằm ở [QuanVongHuu/MCP-gateway-rbac](https://github.com/QuanVongHuu/MCP-gateway-rbac). Những thư mục bạn sẽ đụng tới:

```text
MCP-gateway-rbac/
├── bootstrap.sh              # cài một lần: cụm kind, Gateway API, agentgateway, image mock
├── run.sh                    # chạy mỗi ngày: áp toàn bộ cấu hình, chờ hệ thống sẵn sàng
├── deploy/
│   ├── agentgateway/         # Gateway, HTTPRoute, backend gộp 5 target
│   ├── auth/jwt.yaml         # xác thực JWT + chuyển danh tính sang header
│   ├── keycloak/             # realm, client của từng agent
│   └── network/backends.yaml # chặn gọi thẳng vào backend (NetworkPolicy)
├── rbac/tool-access.yaml     # ma trận phân quyền: only source of truth
├── servers/                  # 5 mock MCP server viết bằng FastMCP
├── observability/            # access log, Loki, Alloy, dashboard Grafana
├── tests/
│   └── expected/agent-tool-access.json  # ma trận phân quyền KỲ VỌNG
└── evidence/                 # đầu ra kiểm thử đã lược bí mật
```

Hãy để ý cặp `rbac/tool-access.yaml` và `tests/expected/agent-tool-access.json`. Một bên là quyền *đang cấu hình*, một bên là quyền *mong muốn*. Bộ kiểm thử sẽ so hai thứ này với nhau, và đây là xương sống của cả project.

## 3.4. Ma trận phân quyền
21 công cụ được chia làm hai loại: **16 công cụ đọc** (xem log, xem lineage, liệt kê DAG...) và **5 công cụ ghi/thực thi** (`radar_manage_workload`, `openmetadata_patch_entity`, `dbt_test`, `airflow_trigger_dag`, `airflow_pause_dag`). Ranh giới đọc/ghi này là nền móng để thiết kế vai trò.

Với **người dùng**, vai trò đặt theo chức danh: `analyst`, `bi_engineer`, `data_engineer`, `data_admin`. Còn với **agent**, mình chia vai trò theo *năng lực trên từng hệ thống*: mỗi hệ thống có một mức `viewer` (chỉ đọc) và một mức `operator`/`editor` (đọc + ghi).

Tại sao không cho agent dùng luôn vai trò của người? Lấy ví dụ agent xử lý sự cố: nó cần khởi động lại ứng dụng trên Kubernetes và đọc thông tin Spark. Nếu cấp `data_engineer`, nó nhận 16 công cụ đọc trên cả 5 hệ thống, thừa rất nhiều mà lại *thiếu* đúng cái quyền restart nó cần. Ghép `kube_operator` + `spark_viewer` thì nó nhận đúng **7 công cụ**, không hơn không kém.

| Vai trò của agent | radar | spark-history | openmetadata | dbt | airflow | Tổng |
|---|---|---|---|---|---|---|
| kube_viewer | Đọc | – | – | – | – | 3 |
| kube_operator | Đọc + ghi | – | – | – | – | 4 |
| spark_viewer | – | Đọc | – | – | – | 3 |
| metadata_editor | – | – | Đọc + ghi | – | – | 4 |
| dbt_operator | – | – | – | Đọc + ghi | – | 5 |
| airflow_viewer | – | – | – | – | Đọc | 3 |
| airflow_operator | – | – | – | – | Đọc + ghi | 5 |
| kube_operator + spark_viewer | Đọc + ghi | Đọc | – | – | – | 7 |
| platform_admin | Tất cả | Tất cả | Tất cả | Tất cả | Tất cả | 21 |

Mình tạo **10 agent**, mỗi agent gắn với vai trò tương ứng. Trong đó có hai agent sinh ra không phải để làm việc mà để thử agent với "không vai trò" và "toàn quyền": `no-access-agent` không có vai trò nào, dùng để chứng minh mặc định từ chối; còn `platform-admin-agent` có toàn quyền, dùng để chứng minh cả 21 công cụ đều gọi được.

# 4. Cài đặt
## 4.1. Chuẩn bị
Bạn cần một máy có Docker (cấp cho nó khoảng **8 GB RAM**) và vài công cụ dòng lệnh. Cài một phát cho nhanh:

```bash
# Windows (PowerShell). Cài thêm Git for Windows nếu chưa có Git Bash
winget install Docker.DockerDesktop Kubernetes.kind Kubernetes.kubectl Helm.Helm jqlang.jq OpenJS.NodeJS.LTS

# macOS (Homebrew)
brew install kind kubectl helm jq node
brew install --cask docker
```

Trên Windows dùng WSL 2 thì chỉnh RAM bằng cách thêm `memory=8GB` dưới mục `[wsl2]` trong file `%UserProfile%\.wslconfig`. Mở terminal mới để các công cụ vừa cài nhận `PATH`. Và nhớ: **trên Windows, chạy mọi lệnh bên dưới trong Git Bash**, không phải PowerShell hay cmd.

## 4.2. Clone và khởi tạo cụm
Bước này gồm ba lệnh lớn: tạo cụm, cài Calico, rồi chạy `bootstrap.sh`. Thứ tự rất quan trọng, mình giải thích ngay bên dưới.

```bash
git clone https://github.com/QuanVongHuu/MCP-gateway-rbac.git
cd MCP-gateway-rbac

# 1. Tạo cụm kind tên gatewayapi, tắt phần mạng mặc định
kind create cluster --name gatewayapi --config deploy/cluster/kind-config.yaml

# 2. Cài Calico làm phần mạng cho cụm
kubectl apply -f https://raw.githubusercontent.com/projectcalico/calico/v3.33.0/manifests/calico.yaml
kubectl wait --for=condition=Ready nodes --all --timeout=300s

# 3. Cài phần còn lại
./bootstrap.sh
```

**Vì sao phải tự cài Calico?** Trong Kubernetes, việc "Pod này được nói chuyện với Pod kia" do một thành phần gọi là **CNI** (Container Network Interface) đảm nhiệm. Nói đơn giản, CNI là phần mềm lo đường mạng bên trong cụm. Ở [mục 5.6](#56-cô-lập-mạng-bằng-networkpolicy), mình sẽ dùng **NetworkPolicy** để ra luật "chỉ gateway mới được gọi vào backend". Nhưng NetworkPolicy chỉ là một tờ khai báo luật. Người thực sự chặn kết nối là CNI. Mà CNI mặc định của kind (tên là kindnet) lại **không biết đọc NetworkPolicy**. Hệ quả là bạn apply file luật, Kubernetes vẫn báo `created` thành công, nhưng mọi Pod vẫn gọi thẳng được backend. Không có dòng cảnh báo nào cả. Mình phát hiện ra chuyện này chỉ nhờ bộ kiểm thử.

Vì vậy file `deploy/cluster/kind-config.yaml` tắt CNI mặc định (`disableDefaultCNI: true`) để mình cài **Calico**, một CNI có thực thi NetworkPolicy. Lưu ý là ngay sau lệnh 1, node sẽ ở trạng thái `NotReady` vì cụm chưa có mạng. Đó là bình thường, cài Calico xong node mới chuyển sang `Ready`.

**Vì sao không được đổi tên cụm?** OpenMetadata bản thật không chạy trong cụm mà chạy bằng Docker Compose bên ngoài. Nó vẫn cần hỏi Keycloak (nằm trong cụm) để lấy khóa công khai kiểm tra token. Cách duy nhất nó với tới được là gọi vào chính container đang đóng vai node của kind, ở địa chỉ `gatewayapi-control-plane:30802`. Tên container này do kind đặt theo công thức `<tên cụm>-control-plane`, và địa chỉ đó đã được ghi cứng trong cấu hình OpenMetadata. Đặt tên cụm khác `gatewayapi` thì OpenMetadata không tìm được Keycloak. Đó cũng là lý do lệnh 1 có `--name gatewayapi`: file `kind-config.yaml` đang ghi tên cụm là `mcp`, và `--name` sẽ ghi đè tên đó.

![Vì sao tên cụm phải là gatewayapi]({{ '/assets/img/mcp-gateway-cluster-name.png' | relative_url }})
*Vì sao tên cụm phải là gatewayapi.*

Sau cùng, `bootstrap.sh` làm ba việc, việc nào đã làm rồi thì bỏ qua nên chạy lại bao nhiêu lần cũng không sao:

**1)** Thấy cụm `gatewayapi` đã có thì bỏ qua bước tạo cụm, chỉ chuyển `kubectl` sang context `kind-gatewayapi`.

**2)** Cài Gateway API (v1.6.0) và agentgateway (Helm chart v1.5.0).

**3)** Build image mock `mcp-mocks:dev` và nạp vào cụm.

## 4.3. Khởi động hằng ngày
```bash
./run.sh          # hoặc: ./run.sh test   để chạy luôn bộ kiểm thử ở cuối
```

`run.sh` kiểm tra bước khởi tạo trước, thiếu gì nó báo tên bước đó. Sau đó nó áp các lớp cấu hình theo đúng thứ tự phụ thuộc: gateway và mock → Keycloak → realm → client của agent → xác thực JWT → phân quyền → NetworkPolicy → access log → bộ giám sát.

Lần đầu sẽ tải khoảng **4 GB** và mất vài phút, đi pha ly cà phê ☕. Những lần sau chỉ khởi động lại thứ còn thiếu. Khi thấy dòng `The system is up.` là xong:

| Cái gì | Ở đâu |
|---|---|
| MCP endpoint | `http://localhost:8080/mcp` |
| Keycloak | `http://localhost:8002` (`admin` / `admin`) |
| Grafana dashboard | `http://localhost:3000` (`admin` / `admin`) |

Thử lấy token của một người dùng và xem họ thấy những công cụ nào:

```bash
TOKEN=$(scripts/get-token.sh engineer.user)
npx -y @modelcontextprotocol/inspector@0.21.2 --cli "http://localhost:8080/mcp" \
  --transport http --header "Authorization: Bearer $TOKEN" --method tools/list
```

Đổi `engineer.user` thành `analyst.user`, `multi.user` hay `nobody.user` (mật khẩu đều là `password`) và bạn sẽ thấy danh sách công cụ thay đổi theo.

> Mật khẩu `admin`/`admin` và `password` chỉ dành cho máy cá nhân. Khi đưa lên production cần phải đổi.

# 5. Chi tiết từng bước
## 5.1. Mock MCP server với FastMCP
Muốn test phân quyền thì phải gọi *từng công cụ* với *từng vai trò*, kể cả công cụ ghi. Làm vậy trên Airflow thật thì cứ mỗi lượt test là một lần DAG chạy thật. Nên mình viết 5 mock bằng FastMCP, dùng chung một module (`servers/mockkit.py`).

Mỗi mock có hai đặc điểm. **Thứ nhất**, tên và tham số công cụ bám theo MCP server chính thức của phần mềm gốc. Sau này đổi từ mock sang hàng thật, quy tắc phân quyền không phải sửa lại. **Thứ hai**, mỗi công cụ đều ghi lại "ai đang gọi mình" và trả về trong trường `seen_by_mock`:

```python
@mcp.tool()
def test(ctx, selector=""):
    """EXECUTE: run dbt data tests. Mock: nothing is run."""
    who = seen(ctx, "dbt", "test", {"selector": selector})
    return {"result": "mock: dbt test -> PASS=17 WARN=1 ERROR=1",
            "seen_by_mock": who}
```

Hàm `seen()` ghi ba header danh tính, có header `Authorization` hay không, và vài thông tin không nhạy cảm. Nó **không bao giờ ghi bản thân token**. Nhờ vậy, bộ kiểm thử đứng ở phía backend vẫn xác nhận được: danh tính đến đúng người gọi chưa, token gốc đã bị xóa chưa.

## 5.2. Gộp 5 backend sau một endpoint
Cả năm target được khai báo trong *một* backend duy nhất của agentgateway:

```yaml
kind: AgentgatewayBackend
spec:
  mcp:
    prefixMode: Always          # công cụ hiện ra dạng {target}_{tool}
    targets:
    - name: dbt
      static: {host: dbt.mcp.svc.cluster.local, port: 80, path: /mcp,
               protocol: StreamableHTTP}
    # ... 4 target còn lại khai báo y hệt
```

`prefixMode: Always` gắn tên target vào trước tên công cụ, ví dụ `list_namespaces` của radar thành `radar_list_namespaces`. Agent chỉ thấy một server với 21 công cụ, không cần biết phía sau có bao nhiêu hệ thống.

Đổi lại, **tên target trở thành sợi dây nối mọi thứ**: mock, Service Kubernetes, quy tắc phân quyền, bộ kiểm thử. Lệch một ký tự ở bất kỳ đâu là công cụ bị chặn, mà không có dòng lỗi nào chỉ ra nguyên nhân. Thêm một cú lừa nữa: trong quy tắc phân quyền, `mcp.tool.name` là tên **không có tiền tố**. Viết `mcp.tool.name == "radar_list_namespaces"` là không khớp gì cả. Phải viết `mcp.tool.target == "radar" && mcp.tool.name == "list_namespaces"`.

## 5.3. Danh tính agent trên Keycloak
Người dùng đăng nhập bằng mật khẩu. Agent thì không có ai ngồi gõ mật khẩu, nên mỗi agent là một **client** riêng trên Keycloak, tự xin token bằng luồng **client credentials** của OAuth 2.0: trình `client_id` + `client_secret`, nhận về JWT.

```bash
curl -s -X POST http://localhost:8002/realms/mcp/protocol/openid-connect/token \
  -d grant_type=client_credentials \
  -d client_id=cluster-observer-agent \
  -d client_secret="$SECRET" | jq -r .access_token
```

Secret nằm trong Kubernetes Secret `agent-client-secrets` (namespace `keycloak`). Một vài điểm mình (và Huy, người phụ trách chính phần này) đã cân nhắc:

**1) Mỗi agent một secret riêng.** Muốn thu hồi một agent thì chỉ cần đổi secret của nó, không ảnh hưởng agent khác.

**2) Secret dài 256 bit, sinh ngẫu nhiên, ghi thẳng vào Kubernetes Secret.** Không in ra màn hình, không commit lên git. File cấu hình realm chỉ giữ biến giữ chỗ kiểu `${CLUSTER_OBSERVER_AGENT_SECRET}`.

**3) Người và agent ở chung một realm, nhận vai trò từ cùng một client `mcp-gateway`.** Gateway nhờ vậy chỉ cần tin một nơi cấp token và một bộ quy tắc.

**4) Nạp agent bằng *partial import*** của Keycloak, để phần realm của người dùng được giữ nguyên.

## 5.4. Xác thực JWT và header định danh
Phần xác thực token nằm trong `deploy/auth/jwt.yaml`:

```yaml
traffic:
  jwtAuthentication:
    mode: Strict
    providers:
    - issuer: http://localhost:8002/realms/mcp
      audiences: [mcp-gateway]
      jwks: {remote: {jwksPath: /realms/mcp/protocol/openid-connect/certs,
                      cacheDuration: "5m"}}
  transformation:
    request:
      set:
      - {name: x-forwarded-user,   value: "jwt.preferred_username"}
      - {name: x-agent-id,         value: "has(jwt.azp) ? jwt.azp : ''"}
      - {name: x-forwarded-groups, value: "has(jwt.roles) ? jwt.roles.join(',') : ''"}
      - {name: x-caller-token,     value: 'request.headers["authorization"]'}
      remove: [authorization]
```

Ba điều đáng nói ở đây:

**1) Gắn vào Gateway, không gắn vào từng route.** Route nào thêm sau cũng tự động được bảo vệ, không sợ quên.

**2) `set` là ghi đè.** Nếu client cố tình gửi kèm `x-forwarded-user: admin`, giá trị đó bị thay bằng giá trị lấy từ token đã kiểm tra. Không ai mạo danh được qua header.

**3) Token gốc chỉ được "gửi tạm".** Nó được chuyển sang header nội bộ `x-caller-token` (để dành cho bước token exchange của OpenMetadata), rồi một chính sách thứ hai ở backend xóa nốt header này trước khi yêu cầu rời gateway. Thiếu chính sách thứ hai, backend nào cũng nhận được token gốc.

Khóa công khai của Keycloak được lưu đệm 5 phút. Nên nếu bạn vừa dựng lại Keycloak mà gateway từ chối token hợp lệ, đừng hoảng, đợi tối đa 5 phút hoặc chạy lại `./run.sh`.

## 5.5. Phân quyền theo công cụ bằng CEL
Toàn bộ ma trận phân quyền nằm trong **một** chính sách `Allow` duy nhất (`rbac/tool-access.yaml`). Mỗi quy tắc là một biểu thức CEL (Common Expression Language, một ngôn ngữ biểu thức nhỏ để viết điều kiện kiểu "nếu A và B thì..."):

```yaml
backend:
  mcp:
    authorization:
      action: Allow
      policy:
        matchExpressions:      # các biểu thức được nối bằng phép HOẶC
        - 'has(jwt.roles) && "analyst" in jwt.roles
           && mcp.tool.target == "openmetadata"
           && mcp.tool.name in ["search_metadata", "get_entity_details", "get_entity_lineage"]'
        - 'has(jwt.roles) && "kube_operator" in jwt.roles
           && mcp.tool.target == "radar" && mcp.tool.name == "manage_workload"'
        - 'has(jwt.roles) && "platform_admin" in jwt.roles'
        # ...
```

Vì các quy tắc nối bằng phép HOẶC, ai có nhiều vai trò thì tự nhận **hợp** các quyền, không cần viết quy tắc riêng cho từng tổ hợp. Công cụ nào không khớp quy tắc nào thì vừa bị **ẩn khỏi danh sách** (`tools/list`), vừa bị **chặn khi gọi** (`tools/call`).

Chỗ này có một bài học mình học được bằng thí nghiệm chứ không phải đọc docs. Ban đầu mình định dùng thêm chính sách `Deny` để "chặn radar với `bi_engineer`" cho gọn. Thí nghiệm chồng lấn chính sách (ghi lại trong `rbac/policy-overlap-experiment.md`) cho thấy hai điều:

**1)** `Deny` được xét theo **người gọi** chứ không theo vai trò, và **luôn hơn** `Allow`. Người giữ cả `data_engineer` lẫn `bi_engineer` sẽ mất radar, dù `data_engineer` cho phép.

**2)** Nếu backend **không có** chính sách `Allow` nào, thì nó **mở cho mọi token hợp lệ**, kể cả `nobody.user`. Tức là "mặc định từ chối" chỉ xuất hiện khi đã có ít nhất một chính sách `Allow`.

## 5.6. Cô lập mạng bằng NetworkPolicy
Gateway xác thực và phân quyền kỹ đến đâu cũng vô nghĩa nếu có thể gọi thẳng vào backend mà không qua gateway.

```yaml
kind: NetworkPolicy
metadata: {name: backends-from-gateway-only, namespace: mcp}
spec:
  podSelector: {}               # áp cho mọi Pod trong namespace mcp
  policyTypes: [Ingress]
  ingress:
  - from:
    - namespaceSelector:
        matchLabels: {kubernetes.io/metadata.name: agentgateway-system}
```

Có một giới hạn: OpenMetadata và Spark History bản thật chạy bằng Docker Compose, nằm *ngoài* cụm, nên NetworkPolicy không bảo vệ được chúng.

## 5.7. Giám sát allow/deny
Access log mặc định của agentgateway không cho biết *ai* bị chặn ở *công cụ nào*. Nên mình gắn thêm sáu trường vào log: tên người dùng, mã agent, danh sách vai trò, phương thức MCP, target và tên công cụ.

```yaml
frontend:
  accessLog:
    attributes:
      add:
      - {name: user,       expression: 'has(jwt.preferred_username) ? jwt.preferred_username : "anonymous"'}
      - {name: agent_id,   expression: 'has(jwt.azp) ? jwt.azp : ""'}
      - {name: roles,      expression: 'has(jwt.roles) ? jwt.roles : []'}
      - {name: mcp_tool,   expression: 'has(mcp.tool.name) ? mcp.tool.name : ""'}
      # ... mcp_method, mcp_target
```

Các trường được lấy từ **token đã kiểm tra**, không phải từ header client gửi, nên không ai ghi được tên người khác vào log. Token thì không bao giờ ghi vào log.

Alloy thu log của Pod gateway, đẩy về Loki, Grafana đọc từ Loki và vẽ dashboard. Nhớ chi tiết `400 Unknown tool` ở [mục 3.2](#32-kiến-trúc) không? Vì gateway không có mã lỗi riêng cho "không có quyền", dashboard phải tự phân loại: `tools/call` trả **200** là cho phép, trả **400 kèm `Unknown tool`** là bị chặn.

![Dashboard allow/deny trên Grafana]({{ '/assets/img/mcp-gateway-grafana.png' | relative_url }})
*Dashboard allow/deny trên Grafana.*

Dashboard có tám ô, từ số đếm allow/deny, biểu đồ theo người dùng, vai trò, công cụ cho tới log từng lệnh gọi. Câu hỏi ___"ai đã gọi gì, có bị chặn không"___ giờ chỉ cần vài bộ lọc là có câu trả lời.

## 5.8. Kiểm chứng
Ma trận phân quyền được viết ra **hai lần**: một lần trong chính sách (`rbac/tool-access.yaml`), một lần dưới dạng dữ liệu kỳ vọng (`tests/expected/agent-tool-access.json`). Hai bộ kiểm thử dùng chung bản kỳ vọng này:

**1) Kiểm thử tĩnh** (`tests/static_contract_test.mjs`): đối chiếu ma trận kỳ vọng với danh mục công cụ, chính sách và realm, **không cần bật cụm**. Sửa chính sách mà quên sửa ma trận là bị bắt ngay trên máy.

**2) Kiểm thử đầu cuối** (`tests/agent_rbac_smoke.py`): 10 agent xin token thật, gọi `tools/list` thật qua gateway, so khớp **từng tên công cụ** (không phải so số lượng) với kỳ vọng, rồi mỗi agent thử gọi một công cụ trong quyền và một công cụ ngoài quyền. Sai một phép so là dừng.

Kết quả, nói ngắn gọn:

| Hạng mục | Kỳ vọng | Thực tế |
|---|---|---|
| Ô ma trận khớp ở `tools/list` (10 agent × 21 công cụ) | 210 | 210 |
| Lệnh ngoài quyền bị chặn | 9 | 9 |
| Lệnh có bản ghi trong access log | 18 | 18 |
| Pod ở namespace `default` gọi được backend | 0 | 0 |
| Khởi động ấm đạt kiểm thử (5 lần liên tiếp) | 5 | 5 |

Hai kết quả mình thích nhất: `incident-response-agent`, agent duy nhất mang hai vai trò, nhận đúng **7** công cụ (4 radar + 3 Spark), đúng nguyên tắc hợp quyền. Còn `no-access-agent` nhận về danh sách **trống**, dù chính sách không có một quy tắc từ chối nào. Mặc định từ chối hoạt động đúng như thiết kế.

Về tốc độ, khi cụm và image đã có sẵn, áp toàn bộ cấu hình mất trung bình **4,15 giây**, hệ thống sẵn sàng phục vụ sau khoảng **5,2 giây**, và một lượt kiểm thử toàn bộ ma trận mất thêm chưa đến **2 giây**. Năm lần chạy liên tiếp đều đạt, nghĩa là chạy lại script không làm đổi danh tính hay khóa ký, token đang dùng vẫn hợp lệ.

# 6. Dọn dẹp
```bash
docker compose -p openmetadata-real down      # thêm -v nếu muốn xóa luôn dữ liệu
docker compose -p spark-history-real down
kind delete cluster --name gatewayapi
```

Lưu ý là xóa cụm kind **không** tự tắt hai nhóm container Compose của OpenMetadata và Spark History, bạn phải tắt tay như trên. Ngược lại, nếu chỉ tắt hai nhóm container này mà để nguyên cụm, gateway sẽ lỗi với *mọi* người gọi, vì nó kết nối tới tất cả target ngay khi mở phiên. Muốn bật lại thì `./run.sh`.

# 7. Những điều cần cân nhắc
## 7.1. Cấu hình sai không báo lỗi
Ba lỗi mình gặp, cả ba đều im lặng mà không gửi thông báo ở bất kỳ đâu:

**1)** Khối biến đổi header bị đặt lồng nhầm vào trong khối xác thực JWT. Kubernetes từ chối file mới, nhưng **chính sách cũ vẫn chạy**, nên header danh tính giả vẫn tới được backend.

**2)** Viết tên công cụ kèm tiền tố target trong quy tắc phân quyền: công cụ bị ẩn, không báo lỗi.

**3)** NetworkPolicy trên kind không có Calico: được chấp nhận, nhưng không chặn gì.

Cả ba chỉ lộ ra nhờ kiểm thử đầu cuối. Với một hệ thống xây bằng cấu hình, ___kiểm thử theo ma trận kỳ vọng chính là cơ chế an toàn chính___, không phải phần phụ làm cho có.

## 7.2. Tự kiểm chứng hành vi công cụ
Chuyện `Deny` thắng `Allow` và xét theo người gọi ở [mục 5.5](#55-phân-quyền-theo-công-cụ-bằng-cel) là ví dụ rõ nhất. Đọc docs thì tưởng hiểu, chạy thí nghiệm mới biết mình hiểu sai. Mất một buổi chiều cho thí nghiệm đó, nhưng nó quyết định cả cấu trúc của file phân quyền.

## 7.3. Lỗi phân quyền trông y hệt lỗi gõ sai tên
`400 Unknown tool` dùng chung cho cả "không có quyền" lẫn "gõ sai tên". Dashboard vì vậy đếm gộp hai loại này. Trên thực tế, agent lấy tên công cụ từ danh sách nên gõ sai rất hiếm, nhưng quy tắc phân loại này phụ thuộc vào câu thông báo lỗi của agentgateway 1.5.0. Nâng cấp phiên bản là phải kiểm tra lại.

## 7.4. Những chỗ mình chưa làm xong
Thú thật là PoC này chưa trọn vẹn, mình ghi ra đây để không ai tưởng nó đã sẵn sàng cho production:

**1) Chiều từ chối của xác thực chưa có log lưu lại.** Thiếu token → 401, gửi header giả, token gốc không tới backend: mình đã chạy bằng curl nhưng không giữ đầu ra. Token sai chữ ký, sai audience, hết hạn thì chưa có kịch bản. Đây lại chính là chiều kẻ tấn công hay thử đầu tiên.

**2) Log và cấu hình hiện tại chưa khớp hoàn toàn.** Log được ghi khi cả 5 target đều là mock. Sau đó cấu hình đã chuyển 3 target sang phần mềm thật, nhưng chưa có lượt kiểm thử đầu cuối nào trên cấu hình mới này.

**3) Token exchange cho OpenMetadata** mới có cấu hình, chưa có log.

**4) Mock không có tác dụng phụ**, nên kết quả chưa nói được gì về quyền trên *tài nguyên* thật như namespace, DAG hay thực thể metadata.

# Kết luận
Nếu phải tóm cả project vào vài lời khuyên cho một nhóm sắp đưa AI Agent vào vận hành, mình sẽ nói:

**1)** Dựng **một điểm truy cập MCP duy nhất** ngay từ đầu, đừng đợi có năm endpoint rồi mới gom.

**2)** Cho **mỗi agent một danh tính riêng**, vai trò chia theo **năng lực**, không theo chức danh.

**3)** **Tách quyền ghi khỏi quyền đọc.** Quyền ghi chỉ cấp cho đúng agent cần đúng thao tác đó.

**4)** Viết **ma trận phân quyền kỳ vọng thành dữ liệu**, và mọi thay đổi chính sách phải đi kèm cập nhật ma trận.

Bước tiếp theo của mình là lấp các khoảng trống log ở [mục 7.4](#74-những-chỗ-mình-chưa-làm-xong), rồi đi tiếp sang phân quyền ở mức tài nguyên (bắt đầu từ Kubernetes RBAC theo namespace), xoay vòng secret của agent, và cảnh báo khi số lệnh bị chặn tăng bất thường.

# FAQ
## Sao không cấp cho mỗi agent một token riêng của từng hệ thống cho nhanh?
Được, nhưng bạn quay lại đúng vấn đề số 1 và số 3: quản lý quyền ở năm nơi, log ở năm nơi. Một agent có năm loại token thì thu hồi phải làm ở năm nơi. Gateway gom tất cả về một token và một access log.

## Sao gateway trả 400 mà không phải 403?
Đó là hành vi của agentgateway: công cụ không có quyền bị coi như không tồn tại. Ưu điểm là không để lộ hệ thống có những công cụ gì. Nhược điểm là khó phân biệt với lỗi gõ sai tên (xem [mục 7.3](#73-lỗi-phân-quyền-trông-y-hệt-lỗi-gõ-sai-tên)).

## Ẩn công cụ khỏi danh sách rồi thì cần chặn lúc gọi nữa làm gì?
Vì một client biết trước tên công cụ không bắt buộc phải gọi `tools/list` trước. Mình đã thử: rút quyền một công cụ, danh sách còn 20, gọi thẳng tên công cụ đó thì nhận 400, và access log ghi `duration=0ms`, tức gateway tự trả lỗi mà không hề chuyển xuống backend.

## Có dùng gateway này với Claude Code, Cursor hay các MCP client khác được không?
Về nguyên tắc là được, miễn client hỗ trợ MCP qua HTTP (Streamable HTTP) và cho phép gắn header `Authorization`. Bạn trỏ client tới `http://localhost:8080/mcp` và kẹp token vào. Bộ kiểm thử của mình dùng MCP Python SDK và MCP Inspector, các client khác mình chưa thử trực tiếp.

## Đưa lên production thì cần thêm gì?
Ít nhất là: đổi toàn bộ mật khẩu mặc định, dùng kho quản lý bí mật chuyên dụng thay cho Kubernetes Secret thuần, chạy nhiều bản sao gateway cho tính sẵn sàng cao, đo độ trễ mà gateway thêm vào mỗi lệnh, và lấp hết các khoảng trống ở [mục 7.4](#74-những-chỗ-mình-chưa-làm-xong).

# Đọc thêm
- Mã nguồn đầy đủ và hướng dẫn: [QuanVongHuu/MCP-gateway-rbac](https://github.com/QuanVongHuu/MCP-gateway-rbac)
- [Model Context Protocol, đặc tả chính thức](https://modelcontextprotocol.io/specification)
- [agentgateway](https://agentgateway.dev)
- [Keycloak, tài liệu về service account và client credentials](https://www.keycloak.org/docs/latest/server_admin/)
- [RFC 8693, OAuth 2.0 Token Exchange](https://datatracker.ietf.org/doc/html/rfc8693)
- [Kubernetes NetworkPolicy](https://kubernetes.io/docs/concepts/services-networking/network-policies/)

# Nguồn trích dẫn
- Muhil Varnan V., [What is an MCP Server? A friendly introduction for the Agentic AI world](https://medium.com/@muhilvarnan.v/what-is-an-mcp-server-a-friendly-introduction-for-the-agentic-ai-world-50eacd573d8e), Medium (nguồn ảnh MCP như cổng USB)
- [Luật Trí tuệ nhân tạo của Việt Nam (Luật số 134/2025/QH15)](https://hethongphapluat.com/law-no-134-2025-qh15-dated-december-10-2025-on-artificial-intelligence.html)
- [EU AI Act, Điều 12: Record-keeping](https://artificialintelligenceact.eu/article/12/)
- [EU AI Act, Điều 14: Human oversight](https://artificialintelligenceact.eu/article/14/)
- IMDA Singapore, [Model AI Governance Framework for Agentic AI](https://www.imda.gov.sg/-/media/imda/files/about/emerging-tech-and-research/artificial-intelligence/mgf-for-agentic-ai.pdf)
- NIST, [Accelerating the Adoption of Software and AI Agent Identity and Authorization (bản thảo)](https://csrc.nist.gov/pubs/other/2026/02/05/accelerating-the-adoption-of-software-and-ai-agent/ipd)
- VentureBeat, [17 of 40 teams that say they enforce AI agent permissions still share the credentials behind them](https://venturebeat.com/security/17-of-40-teams-that-say-they-enforce-ai-agent-permissions-still-share-the-credentials-behind-them)

# Acknowledgement
Best teammate: Nguyen Tran Thai Huy | [Linkedin](https://www.linkedin.com/in/thai-huy-nguyen-tran-732787343/)

Best mentor: Dinh Van An | [Linkedin](https://www.linkedin.com/in/van-an-dinh/)

