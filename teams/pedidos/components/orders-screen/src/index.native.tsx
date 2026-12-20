// Tela "Pedidos" do app mobile — dona: time pedidos (na web, a zona shell-pedidos em /pedidos).
// Aparece no app quando o time entra no hub (pnpm hub:add pedidos): nova aba por OTA, sem loja.
import { Remote } from "@poc/remote-api";
import { Txt, View, space } from "@poc/ui-native";

export default function OrdersScreen() {
  return (
    <View style={{ gap: space(8) }}>
      <View style={{ gap: space(4) }}>
        <View style={{ gap: space(1) }}>
          <Txt variant="mono" size={12} color="mutedForeground">
            PÓS-VENDA
          </Txt>
          <Txt variant="display" weight={700} size={32}>
            Meus pedidos
          </Txt>
        </View>
        <Remote name="order-tracker" placeholderHeight={420} />
      </View>
      <View style={{ gap: space(4) }}>
        <Txt variant="display" weight={700} size={24}>
          Compre de novo
        </Txt>
        <Remote name="buy-again" placeholderHeight={420} props={{ limit: 4 }} />
      </View>
    </View>
  );
}
