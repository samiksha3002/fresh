import { categoryQuestions, sources } from "@lib/util/category-questions"

export default function CategoryQuestions({ handle }: { handle: string }) {
  const questions = categoryQuestions(handle)
  if (!questions.length) return null
  return (
    <section aria-labelledby="category-questions" className="content-container mx-auto max-w-7xl px-4 pb-14 md:px-8">
      <div className="max-w-3xl">
        <h2 id="category-questions" className="mb-6 font-serif text-2xl font-normal text-zinc-900">Common questions</h2>
        <div className="space-y-6">
          {questions.map(({ question, answer, source }) => (
            <div key={question} className="border-b border-black/5 pb-6">
              <h3 className="text-base font-medium text-zinc-900">{question}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                {answer}{" "}
                <a href={sources[source].url} target="_blank" rel="noopener noreferrer" className="underline">Source: {sources[source].name}</a>
              </p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-zinc-500">General information, not medical advice. If a skin or scalp problem doesn’t improve, see a dermatologist.</p>
      </div>
    </section>
  )
}
