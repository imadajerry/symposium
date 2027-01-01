package com.quickquery.portal.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Groups near-duplicate student questions so a teacher can answer a recurring question once.
 * Uses embedding similarity when vectors are available and word overlap otherwise.
 */
public final class QuestionClusterer {
  private QuestionClusterer() {}

  /** Cosine similarity at which two questions count as the same question. */
  static final double SEMANTIC_THRESHOLD = 0.80;
  /** Word-overlap (Jaccard) at which two questions count as the same, with no embeddings. */
  static final double LEXICAL_THRESHOLD = 0.40;

  public record Item(UUID id, String text, int upvotes, boolean answered, float[] vector) {}

  public record Cluster(String representative, List<UUID> questionIds, int size, int unanswered, int upvotes) {}

  /** Returns clusters of two or more questions, biggest first. Singletons are left out. */
  public static List<Cluster> cluster(List<Item> items) {
    List<List<Item>> groups = new ArrayList<>();
    List<Set<String>> tokens = items.stream().map(i -> (Set<String>) new HashSet<>(Ranking.tokens(i.text()))).toList();
    List<List<Integer>> members = new ArrayList<>();
    for (int i = 0; i < items.size(); i++) {
      int bestGroup = -1;
      double best = 0;
      for (int g = 0; g < members.size(); g++) {
        // single link: a question joins a group if it is close to any member
        for (int j : members.get(g)) {
          double sim = similarity(items.get(i), tokens.get(i), items.get(j), tokens.get(j));
          if (sim > best) { best = sim; bestGroup = g; }
        }
      }
      if (bestGroup >= 0) members.get(bestGroup).add(i);
      else members.add(new ArrayList<>(List.of(i)));
    }
    List<Cluster> out = new ArrayList<>();
    for (List<Integer> group : members) {
      if (group.size() < 2) continue;
      List<Item> g = group.stream().map(items::get).toList();
      out.add(new Cluster(representative(g), g.stream().map(Item::id).toList(), g.size(),
          (int) g.stream().filter(x -> !x.answered()).count(), g.stream().mapToInt(Item::upvotes).sum()));
    }
    out.sort(Comparator.comparingInt(Cluster::size).reversed().thenComparing(Comparator.comparingInt(Cluster::unanswered).reversed()));
    return out;
  }

  /** Returns the similarity if it clears the matching threshold, else 0. */
  private static double similarity(Item a, Set<String> ta, Item b, Set<String> tb) {
    if (a.vector() != null && b.vector() != null && a.vector().length == b.vector().length) {
      double s = Ranking.cosine(a.vector(), b.vector());
      return s >= SEMANTIC_THRESHOLD ? s : 0;
    }
    if (ta.isEmpty() || tb.isEmpty()) return 0;
    long common = ta.stream().filter(tb::contains).count();
    double j = (double) common / (ta.size() + tb.size() - common);
    return j >= LEXICAL_THRESHOLD ? j : 0;
  }

  /** The member most similar to the others (the "typical" wording), or the first if no vectors. */
  private static String representative(List<Item> group) {
    Item best = group.get(0);
    double bestScore = -1;
    for (Item a : group) {
      double total = 0;
      for (Item b : group) {
        if (a == b) continue;
        total += a.vector() != null && b.vector() != null ? Ranking.cosine(a.vector(), b.vector()) : 0;
      }
      if (total > bestScore) { bestScore = total; best = a; }
    }
    return best.text().strip();
  }
}
