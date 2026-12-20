// Tela "Carrinho" do app mobile — dona: time checkout (na web, a zona shell-checkout).
import { Remote } from "@poc/remote-api";
import { Txt, View, space } from "@poc/ui-native";

export default function CartScreen() {
  return (
    <View style={{ gap: space(5) }}>
      <View style={{ gap: space(1) }}>
        <Txt variant="mono" size={12} color="mutedForeground">
          CHECKOUT
        </Txt>
        <Txt variant="display" weight={700} size={32}>
          Seu carrinho
        </Txt>
      </View>
      <Remote name="cart-summary" placeholderHeight={320} />
    </View>
  );
}
