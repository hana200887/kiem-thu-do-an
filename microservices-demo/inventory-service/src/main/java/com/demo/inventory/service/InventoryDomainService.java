package com.demo.inventory.service;

import com.demo.inventory.dto.CreateProductRequest;
import com.demo.inventory.dto.StockActionRequest;
import com.demo.inventory.dto.StockItemRequest;
import com.demo.inventory.entity.Product;
import com.demo.inventory.repository.ProductRepository;
import jakarta.transaction.Transactional;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class InventoryDomainService {

    private final ProductRepository productRepository;

    public InventoryDomainService(ProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    public Product createProduct(CreateProductRequest req) {
        productRepository.findBySku(req.sku()).ifPresent(p -> {
            throw new IllegalArgumentException("SKU already exists: " + req.sku());
        });
        Product product = new Product(req.sku(), req.name(), req.availableQuantity());
        return productRepository.save(product);
    }

    public List<Product> listProducts() {
        return productRepository.findAll();
    }

    @Transactional
    public void reserve(StockActionRequest req) {
        for (StockItemRequest item : req.items()) {
            Product product = productRepository.findBySku(item.sku())
                    .orElseThrow(() -> new IllegalArgumentException("Product not found: " + item.sku()));
            if (product.getAvailableQuantity() < item.quantity()) {
                throw new IllegalStateException("Insufficient stock for SKU: " + item.sku());
            }
            product.setAvailableQuantity(product.getAvailableQuantity() - item.quantity());
        }
    }

    @Transactional
    public void release(StockActionRequest req) {
        for (StockItemRequest item : req.items()) {
            Product product = productRepository.findBySku(item.sku())
                    .orElseThrow(() -> new IllegalArgumentException("Product not found: " + item.sku()));
            product.setAvailableQuantity(product.getAvailableQuantity() + item.quantity());
        }
    }
}
