// Tela "Início" do app mobile — dona: time produto (na web, a zona shell-home é do mesmo time).
// O app só monta as abas; a tela vem do hub, por OTA, como qualquer componente. Dentro dela,
// os componentes de outros times entram por <Remote> (versão escolhida pelo app).
import { Remote } from "@poc/remote-api";
import { Txt, View, space } from "@poc/ui-native";

export default function HomeScreen() {
  return (
    <View style={{ gap: space(8) }}>
      <Remote
        name="promo-banner"
        placeholderHeight={260}
        props={{
          eyebrow: "publicado pelo registry · sem loja",
          title: "Semana dos componentes",
          subtitle: "Esta vitrine chegou em runtime: o app não foi recompilado nem publicado na loja.",
        }}
      />
      <View style={{ gap: space(4) }}>
        <View style={{ gap: space(1) }}>
          <Txt variant="mono" size={12} color="mutedForeground">
            RECOMENDADOS PARA VOCÊ
          </Txt>
          <Txt variant="display" weight={700} size={28}>
            Escolhidos pelo catálogo
          </Txt>
        </View>
        <Remote name="recommendations" placeholderHeight={560} props={{ limit: 4 }} />
      </View>
    </View>
  );
}
