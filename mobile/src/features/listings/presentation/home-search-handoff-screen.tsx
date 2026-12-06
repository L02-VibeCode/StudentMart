import { Text } from "react-native";
import { AuthButton, AuthLayout, styles } from "../../auth/presentation/auth-components";
import type { HomeSearchIntent } from "../business/home-model";
/** #150 owns Search Results; keep intent truthful until it exists. */
export function HomeSearchHandoffScreen({intent,onBack}:{intent:HomeSearchIntent;onBack():void}){
 return <AuthLayout title="Tìm kiếm tin đăng" subtitle="Tìm kiếm công khai chưa sẵn sàng trong phiên bản này. Lựa chọn của bạn được giữ để quay lại trang chủ.">
 {!!intent.query&&<Text style={styles.label}>Từ khóa: {intent.query}</Text>}
 <Text style={styles.subtitle}>Loại tin: {intent.type==="SELL"?"Tin bán":intent.type==="BUY"?"Tìm mua":"Trao đổi"}</Text>
 {!!intent.categoryName&&<Text style={styles.subtitle}>Danh mục: {intent.categoryName}</Text>}
 <AuthButton label="Quay về trang chủ" onPress={onBack}/>
 </AuthLayout>;
}
