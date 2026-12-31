import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Como excluir seus dados" };

export default function ExclusaoDeDadosPage() {
  return (
    <article className="max-w-[65ch] space-y-6">
      {/* Aparece quando o endereço termina em #concluida, para onde a exclusão leva. */}
      <p
        id="concluida"
        role="status"
        className="hidden scroll-mt-24 rounded-xl bg-inflow-tint px-4 py-3 font-medium text-inflow target:block"
      >
        Sua conta e seus dados foram excluídos.
      </p>
      <h1 className="page-title">Como excluir seus dados</h1>
      <ol className="list-decimal space-y-2 pl-5">
        <li>Entre no app como você entra sempre.</li>
        <li>
          Abra{" "}
          <Link href="/perfil" className="font-semibold text-brand underline underline-offset-4">
            Perfil
          </Link>{" "}
          e toque em “Excluir minha conta e meus dados”.
        </li>
        <li>Confirme que é você. A exclusão acontece na hora.</li>
      </ol>
      <section>
        <h2 className="card-title">O que é apagado</h2>
        <p className="mt-1">
          Sua conta, lançamentos, categorias, limites e cartões cadastrados (só o apelido e os dias da fatura), e os grupos que você criou, com nomes, e-mails, celulares e chaves Pix
          dos participantes. Nos grupos criados por outra pessoa, você sai, e o e-mail ou celular, o nome e o Pix que você informou
          são apagados.
        </p>
      </section>
      <section>
        <h2 className="card-title">O que pode restar</h2>
        <p className="mt-1">
          Se você leu notas no dia da exclusão, ficam a quantidade de leituras daquele dia e um código gerado a partir
          do seu e-mail, do seu Facebook ou do seu celular, para o limite diário não recomeçar com uma conta nova. O código não mostra
          seu contato, e não guardamos nome nem valores junto. As fotos das notas e dos comprovantes não são guardadas por
          nós.
        </p>
        <p className="mt-3">
          Em grupo de outra pessoa ficam os gastos e pagamentos lançados, com o nome que ela deu a você, porque fazem parte
          da conta de todos.
        </p>
      </section>
      <section>
        <h2 className="card-title">Quem usa sem entrar</h2>
        <p className="mt-1">
          Os dados ficam só no seu aparelho. Para apagar, limpe os dados deste site nas configurações do navegador.
        </p>
      </section>
    </article>
  );
}
